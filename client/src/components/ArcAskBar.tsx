import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Send, Loader2, Lock, Crown, ArrowUp } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useMerchantPremium } from "@/hooks/useMerchantPremium";
import { useAuth } from "@/hooks/useAuth";
import { useLocation } from "wouter";
import ReactMarkdown from "react-markdown";

interface ArcAskBarProps {
  mode: "docs" | "assistant";
  className?: string;
  onMessagesChange?: (messages: Message[]) => void;
  onLoadingChange?: (isLoading: boolean) => void;
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
}

/**
 * Validates if a code block contains executable code or commands
 * Returns true if valid, false if it should be rendered as normal text
 */
function isValidCodeBlock(code: string): boolean {
  const trimmed = code.trim();
  
  // Empty or whitespace-only blocks are invalid
  if (!trimmed) return false;
  
  // Single word (likely a package name) - invalid unless it's a short command
  if (!trimmed.includes(' ') && !trimmed.includes('\n') && trimmed.length < 20) {
    const validShortCommands = ['npm', 'pip', 'yarn', 'pnpm', 'bun'];
    if (!validShortCommands.includes(trimmed.toLowerCase())) {
      return false;
    }
  }
  
  // Check for executable indicators
  const hasExecutableIndicators = 
    trimmed.includes('npm ') ||
    trimmed.includes('yarn ') ||
    trimmed.includes('pip ') ||
    trimmed.includes('pnpm ') ||
    trimmed.includes('bun ') ||
    trimmed.includes('import ') ||
    trimmed.includes('from ') ||
    trimmed.includes('const ') ||
    trimmed.includes('let ') ||
    trimmed.includes('var ') ||
    trimmed.includes('function ') ||
    trimmed.includes('def ') ||
    trimmed.includes('class ') ||
    trimmed.includes('{') ||
    trimmed.includes('}') ||
    trimmed.includes(';') ||
    trimmed.includes('=') ||
    trimmed.includes('()') ||
    trimmed.includes('=>') ||
    trimmed.includes('async ') ||
    trimmed.includes('await ') ||
    trimmed.includes('return ') ||
    trimmed.includes('export ') ||
    trimmed.includes('require(') ||
    trimmed.includes('curl ') ||
    trimmed.includes('wget ') ||
    trimmed.includes('git ') ||
    trimmed.includes('echo ') ||
    trimmed.includes('$') ||
    trimmed.includes('#!') ||
    /^[a-z]+:\/\//i.test(trimmed); // URLs
  
  // Check for plain English sentences
  const proseIndicators = [
    /\b(to|the|and|or|is|are|was|were|be|been|being|have|has|had|do|does|did|will|would|should|could|may|might|can|must)\b/i,
    /\b(install|use|run|execute|type|enter|copy|paste)\s+(the|a|an)\s+/i,
    /^[A-Z][a-z]+\s+[a-z]+\s+[a-z]+/
  ];
  
  const hasProseIndicators = proseIndicators.some(pattern => pattern.test(trimmed));
  
  // If it has executable indicators, it's valid
  if (hasExecutableIndicators) return true;
  
  // If it looks like prose, it's invalid
  if (hasProseIndicators && !hasExecutableIndicators) return false;
  
  // If it's a single line with no executable indicators, likely invalid
  if (!trimmed.includes('\n') && trimmed.length < 50 && !hasExecutableIndicators) {
    return false;
  }
  
  // Default: if we can't determine, assume valid
  return true;
}

/**
 * Sanitizes markdown response by fixing invalid code blocks
 * Converts code blocks containing non-executable content to normal text or inline code
 * 
 * CRITICAL: Code blocks must be copy-paste safe and executable.
 * Never render single tokens (like "railorpay") as code blocks.
 */
function sanitizeCodeBlocks(text: string): string {
  // Match code blocks with more flexible regex:
  // - ```language\ncontent\n```
  // - ```language\ncontent``` (no closing newline)
  // - ```\ncontent\n``` (no language)
  // - ```content\n``` (no language, no opening newline)
  const codeBlockRegex = /```(\w+)?\s*\n?([\s\S]*?)```/g;
  
  let sanitized = text;
  const matches: Array<{ full: string; language: string; content: string; index: number }> = [];
  
  // Collect all matches first
  let match;
  while ((match = codeBlockRegex.exec(text)) !== null) {
    matches.push({
      full: match[0],
      language: match[1] || '',
      content: match[2],
      index: match.index
    });
  }
  
  // Process matches in reverse order to preserve string indices
  for (let i = matches.length - 1; i >= 0; i--) {
    const { full, content } = matches[i];
    
    if (!isValidCodeBlock(content)) {
      const trimmed = content.trim();
      
      // If it's a single word/token (package name), convert to inline code
      if (!trimmed.includes(' ') && !trimmed.includes('\n') && trimmed.length > 0) {
        // Single token - convert to inline code
        sanitized = sanitized.substring(0, matches[i].index) + 
                   `\`${trimmed}\`` + 
                   sanitized.substring(matches[i].index + full.length);
      } else {
        // Multi-word but invalid - convert to plain text
        sanitized = sanitized.substring(0, matches[i].index) + 
                   trimmed + 
                   sanitized.substring(matches[i].index + full.length);
      }
    }
  }
  
  return sanitized;
}

/**
 * Shared ArcAskBar component for Docs and AI Assistant pages
 * 
 * Docs mode: Light AI, short answers, minimal UI, no chat history
 * Assistant mode: Full chat, longer responses, premium-only
 */
export function ArcAskBar({ mode, className = "", onMessagesChange, onLoadingChange }: ArcAskBarProps) {
  const { premium, isLoading: premiumLoading } = useMerchantPremium();
  const { merchant } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [limitMessage, setLimitMessage] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Check premium access
  const hasPremium = premium?.isPremium && (premium.plan === "premium" || premium.plan === "enterprise");

  // In docs mode, free users can use it (with limits)
  // In assistant mode, premium is required
  const canUse = mode === "docs" ? true : hasPremium;

  // Scroll to bottom when messages change (assistant mode only)
  useEffect(() => {
    if (mode === "assistant") {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, mode]);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + "px";
    }
  }, [input]);

  const assistMutation = useMutation({
    mutationFn: async (question: string) => {
      onLoadingChange?.(true);
      const response = await apiRequest("POST", "/api/ai/assist", {
        question,
        mode // Send mode to backend
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`${response.status}: ${JSON.stringify(errorData)}`);
      }
      return await response.json();
    },
    onSuccess: (data) => {
      const assistantMessage: Message = {
        id: `msg-${Date.now()}-assistant`,
        role: "assistant",
        content: data.answer,
        timestamp: new Date(),
      };

      if (mode === "docs") {
        // Docs mode: Replace messages (single Q&A)
        setMessages([assistantMessage]);
        onMessagesChange?.([assistantMessage]);
      } else {
        // Assistant mode: Append to conversation
        setMessages((prev) => {
          const newMessages = [...prev, assistantMessage];
          onMessagesChange?.(newMessages);
          return newMessages;
        });
      }

      setLimitMessage(null);
      onLoadingChange?.(false);
    },
    onError: (error: any) => {
      onLoadingChange?.(false);
      let errorMessage = "Failed to get response";
      let limitType: "hourly" | "daily" | null = null;

      if (error?.message) {
        const message = error.message;
        try {
          const match = message.match(/^\d+:\s*(.+)$/);
          if (match) {
            const jsonStr = match[1];
            const errorData = JSON.parse(jsonStr);
            errorMessage = errorData.message || errorData.error || message;
            limitType = errorData.limitType || null;
          } else {
            errorMessage = message;
          }
        } catch {
          errorMessage = message;
        }
      }

      // Handle rate limit errors
      if (errorMessage.includes("hourly usage limit") || limitType === "hourly") {
        setLimitMessage("You've reached the hourly usage limit. Try again in a little while.");
      } else if (errorMessage.includes("today's usage limit") || limitType === "daily") {
        setLimitMessage("You've reached today's usage limit. Limits reset automatically tomorrow.");
      } else {
        // Check if it's an authentication error
        if (errorMessage.includes("Unauthorized") || errorMessage.includes("401")) {
          if (mode === "docs") {
            const authErrorMsg: Message = {
              id: `msg-${Date.now()}-error`,
              role: "assistant",
              content: "Please log in to use the AI Assistant. You can create a free account to get started.",
              timestamp: new Date(),
            };
            setMessages([authErrorMsg]);
          } else {
            const errorMsg: Message = {
              id: `msg-${Date.now()}-error`,
              role: "assistant",
              content: `Error: ${errorMessage}`,
              timestamp: new Date(),
            };
            setMessages((prev) => [...prev, errorMsg]);
          }
        } else {
          const errorMsg: Message = {
            id: `msg-${Date.now()}-error`,
            role: "assistant",
            content: `Error: ${errorMessage}`,
            timestamp: new Date(),
          };
          if (mode === "docs") {
            setMessages([errorMsg]);
          } else {
            setMessages((prev) => [...prev, errorMsg]);
          }
        }
      }

      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
    },
  });

  const handleSend = () => {
    if (!input.trim() || assistMutation.isPending || !canUse) return;

    const userMessage: Message = {
      id: `msg-${Date.now()}-user`,
      role: "user",
      content: input.trim(),
      timestamp: new Date(),
    };

    if (mode === "docs") {
      // Docs mode: Replace messages (single Q&A)
      setMessages([userMessage]);
      onMessagesChange?.([userMessage]);
    } else {
      // Assistant mode: Append to conversation
      setMessages((prev) => {
        const newMessages = [...prev, userMessage];
        onMessagesChange?.(newMessages);
        return newMessages;
      });
    }

    setInput("");
    assistMutation.mutate(input.trim());
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Handle Ctrl+I keyboard shortcut (for docs mode)
  useEffect(() => {
    if (mode === "docs") {
      const handleKeyPress = (e: KeyboardEvent) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "i") {
          e.preventDefault();
          textareaRef.current?.focus();
        }
      };
      window.addEventListener("keydown", handleKeyPress);
      return () => window.removeEventListener("keydown", handleKeyPress);
    }
  }, [mode]);

  // Premium gate for assistant mode
  if (mode === "assistant" && !premiumLoading && !hasPremium) {
    return (
      <div className={`border-t border-border bg-background flex-shrink-0 ${className}`}>
        <div className="max-w-4xl mx-auto px-6 py-4">
          <div className="bg-muted/50 border border-border rounded-lg p-4 text-center">
            <Lock className="w-5 h-5 mx-auto mb-2 text-muted-foreground" />
            <p className="text-sm text-muted-foreground mb-3">
              Railor Pay AI Assistant is available for Premium users.
            </p>
            <Button
              onClick={() => setLocation("/pricing")}
              size="sm"
              className="gap-2"
            >
              <Crown className="w-4 h-4" />
              Upgrade to Premium
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Loading state for premium check
  if (mode === "assistant" && premiumLoading) {
    return (
      <div className={`border-t border-border bg-background flex-shrink-0 ${className}`}>
        <div className="max-w-4xl mx-auto px-6 py-4">
          <div className="flex items-center justify-center py-4">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        </div>
      </div>
    );
  }

  // Docs mode: Show messages inline if present
  const showMessages = mode === "docs" && messages.length > 0;

  return (
    <>
      {/* Input area - floating/overlaid for docs mode, fixed bottom for assistant mode */}
      {mode === "docs" ? (
        <div className={`fixed bottom-8 left-1/2 -translate-x-1/2 z-50 w-full max-w-2xl px-4 ${className}`}>
          {/* Messages in docs mode (shown above input) */}
          {showMessages && (
            <div className="mb-4 space-y-3">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  {message.role === "assistant" ? (
                    <div className="max-w-[85%] bg-muted/50 rounded-lg px-4 py-3 border border-border/50">
                      <div className="text-sm text-foreground leading-relaxed">
                        <ReactMarkdown
                          components={{
                            code: ({ node, inline, className, children, ...props }: any) => {
                              if (inline) {
                                return (
                                  <code className="bg-secondary px-1.5 py-0.5 rounded text-xs font-mono" {...props}>
                                    {children}
                                  </code>
                                );
                              }
                              
                              // GUARD: Never render single-token code blocks
                              const codeString = String(children).replace(/\n$/, "");
                              const trimmed = codeString.trim();
                              if (!trimmed.includes(' ') && !trimmed.includes('\n') && trimmed.length > 0 && trimmed.length < 50) {
                                // Check if it's a valid short command (like "npm", "pip")
                                const validShortCommands = ['npm', 'pip', 'yarn', 'pnpm', 'bun'];
                                if (!validShortCommands.includes(trimmed.toLowerCase())) {
                                  // Single token - render as inline code instead
                                  return (
                                    <code className="bg-secondary px-1.5 py-0.5 rounded text-xs font-mono" {...props}>
                                      {trimmed}
                                    </code>
                                  );
                                }
                              }
                              
                              return (
                                <div className="relative my-2 rounded-lg overflow-hidden border border-border/50">
                                  <div className="bg-muted/30 px-3 py-2 border-b border-border/40">
                                    <span className="text-xs text-muted-foreground font-medium">Code</span>
                                  </div>
                                  <div className="bg-background p-3 overflow-x-auto">
                                    <pre className="text-xs font-mono leading-relaxed">
                                      <code {...props}>{children}</code>
                                    </pre>
                                  </div>
                                </div>
                              );
                            },
                            p: ({ node, ...props }) => (
                              <p className="my-2 last:mb-0" {...props} />
                            ),
                          }}
                        >
                          {sanitizeCodeBlocks(message.content)}
                        </ReactMarkdown>
                      </div>
                    </div>
                  ) : (
                    <div className="max-w-[70%] bg-muted rounded-lg px-4 py-2.5 border border-border/50">
                      <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground">
                        {message.content}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Limit message */}
          {limitMessage && (
            <div className="mb-3 text-sm text-muted-foreground">
              {limitMessage}
            </div>
          )}

          {/* Input area - floating design */}
          <div className="relative bg-background/95 backdrop-blur-sm rounded-lg border border-input shadow-lg transition-shadow focus-within:ring-2 focus-within:ring-ring/20">
            <Textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask a question…"
              disabled={assistMutation.isPending || !canUse}
              className="min-h-[56px] max-h-[200px] w-full resize-none bg-transparent border-0 focus-visible:ring-0 focus-visible:ring-offset-0 placeholder:text-muted-foreground py-3 pl-4 pr-24 text-sm disabled:opacity-50"
              rows={1}
            />
            <div className="absolute right-2 bottom-2 flex items-center gap-2">
              <span className="text-xs text-muted-foreground hidden sm:inline">Ctrl+I</span>
              <Button
                onClick={handleSend}
                disabled={!input.trim() || assistMutation.isPending || !canUse}
                size="icon"
                className="h-8 w-8 rounded-full"
              >
                {assistMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowUp className="w-4 h-4" />
                )}
              </Button>
            </div>
          </div>

          {/* Free user hint in docs mode */}
          {!hasPremium && merchant && (
            <p className="mt-2 text-xs text-muted-foreground text-center">
              Limited access for free users.{" "}
              <button
                onClick={() => setLocation("/pricing")}
                className="text-primary hover:underline"
              >
                Upgrade to Premium
              </button>{" "}
              for full AI assistance.
            </p>
          )}
        </div>
      ) : (
        <div className={`border-t border-border bg-background/95 backdrop-blur-sm flex-shrink-0 ${className}`}>
          <div className="max-w-4xl mx-auto px-6 py-4">
            {/* Limit message */}
            {limitMessage && (
              <div className="mb-3 text-sm text-muted-foreground">
                {limitMessage}
              </div>
            )}

            {/* Input area */}
            <div className="relative bg-background rounded-lg border border-input transition-shadow focus-within:ring-2 focus-within:ring-ring/20">
              <Textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about Railor Pay APIs, SDKs, or debugging issues…"
                disabled={assistMutation.isPending || !canUse}
                className="min-h-[70px] max-h-[200px] w-full resize-none bg-transparent border-0 focus-visible:ring-0 focus-visible:ring-offset-0 placeholder:text-muted-foreground py-3 pl-4 pr-12 text-sm disabled:opacity-50"
                rows={1}
              />
              <div className="absolute right-2 bottom-2">
                <Button
                  onClick={handleSend}
                  disabled={!input.trim() || assistMutation.isPending || !canUse}
                  size="icon"
                  className="h-8 w-8"
                >
                  {assistMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
