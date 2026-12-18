import { useState, useRef, useEffect } from "react";
import { DashboardHeader } from "@/components/DashboardHeader";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { useMerchantPremium } from "@/hooks/useMerchantPremium";
import { useLocation } from "wouter";
import { Send, Copy, Check, Loader2, Lock, Crown, Code2, Webhook, CreditCard, Wrench, Package, TestTube, Info } from "lucide-react";
import { ArcAskBar } from "@/components/ArcAskBar";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import ReactMarkdown from "react-markdown";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
}

interface UsageStats {
  hourlyUsed: number;
  hourlyLimit: number;
  hourlyResetAt: number;
  dailyUsed: number;
  dailyLimit: number;
  dailyResetAt: number;
  unlimited?: boolean;
}

/**
 * Validates if a code block contains executable code or commands
 * Returns true if valid, false if it should be rendered as normal text
 * This is a last-resort safety net for frontend rendering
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

export default function DevelopersAIAssistant() {
  const { premium, isLoading: premiumLoading } = useMerchantPremium();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [messages, setMessages] = useState<Message[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Check if user has premium
  const hasPremium = premium?.isPremium && (premium.plan === "premium" || premium.plan === "enterprise");

  // Fetch usage stats
  const { data: usageStats, refetch: refetchUsage } = useQuery<UsageStats>({
    queryKey: ["/api/ai/usage"],
    refetchInterval: 30000, // Refetch every 30 seconds
    enabled: hasPremium,
  });

  // Check if limits are reached (skip check for unlimited users)
  const isUnlimited = usageStats?.unlimited === true;
  const isHourlyLimitReached = !isUnlimited && usageStats ? usageStats.hourlyUsed >= usageStats.hourlyLimit : false;
  const isDailyLimitReached = !isUnlimited && usageStats ? usageStats.dailyUsed >= usageStats.dailyLimit : false;
  const isLimitReached = isHourlyLimitReached || isDailyLimitReached;

  // Quick action prompts
  const quickActions = [
    { label: "Create a payment (API)", prompt: "How do I create a payment using the Railor Pay API?", icon: CreditCard },
    { label: "Generate a payment link", prompt: "How do I generate a payment link for my customers?", icon: Code2 },
    { label: "Verify webhook signature", prompt: "How do I verify webhook signatures in my application?", icon: Webhook },
    { label: "Debug failed transaction", prompt: "How do I debug a failed payment transaction?", icon: Wrench },
    { label: "Setup subscriptions", prompt: "How do I set up recurring subscriptions with Railor Pay?", icon: Package },
    { label: "Test SDK locally", prompt: "How do I test the Railor Pay SDK in my local development environment?", icon: TestTube },
  ];

  const handleQuickAction = (prompt: string) => {
    // Quick actions will be handled by ArcAskBar
    // This is kept for potential future use
  };

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const copyToClipboard = async (text: string, messageId: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(messageId);
      setTimeout(() => setCopiedId(null), 2000);
      toast({
        title: "Copied!",
        description: "Content copied to clipboard",
      });
    } catch (error) {
      toast({
        title: "Failed to copy",
        description: "Please copy manually",
        variant: "destructive",
      });
    }
  };

  // Premium gate page
  if (!premiumLoading && !hasPremium) {
    return (
      <SidebarProvider>
        <div className="flex h-screen w-full">
          <DashboardSidebar />
          <div className="flex-1 flex flex-col">
            <DashboardHeader title="AI assistant" subtitle="Premium" showSearch={false} />
            <main className="flex-1 overflow-auto p-6">
              <div className="max-w-2xl mx-auto mt-20">
                <Card className="border-2">
                  <CardContent className="pt-6">
                    <div className="flex flex-col items-center text-center space-y-6">
                      <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center">
                        <Lock className="w-10 h-10 text-muted-foreground" />
                      </div>
                      <div>
                        <h1 className="text-2xl font-bold mb-2">Railor Pay AI Assistant</h1>
                        <p className="text-muted-foreground mb-6">
                          Railor Pay AI Assistant is available for Premium users.
                        </p>
                      </div>
                      <Button
                        onClick={() => setLocation("/pricing")}
                        size="lg"
                        className="gap-2"
                      >
                        <Crown className="w-4 h-4" />
                        Upgrade to Premium
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </main>
          </div>
        </div>
      </SidebarProvider>
    );
  }

  // Loading state
  if (premiumLoading) {
    return (
      <SidebarProvider>
        <div className="flex h-screen w-full">
          <DashboardSidebar />
          <div className="flex-1 flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        </div>
      </SidebarProvider>
    );
  }

  // Developer Assistant UI - Professional Tool
  return (
    <SidebarProvider>
      <div className="flex h-screen w-full bg-background">
        <DashboardSidebar />
        <div className="flex flex-col flex-1 overflow-hidden">
          {/* Header */}
          <header 
            className="flex items-center justify-between gap-4 px-6 border-b border-border/50 bg-background/95 backdrop-blur-sm flex-shrink-0"
            style={{ height: 'var(--app-header-height)' }}
          >
            <div className="flex items-center gap-3">
              <SidebarTrigger className="h-6 w-6" />
              <div>
                <h1 className="text-base font-semibold leading-tight">Railor Pay Developer Assistant</h1>
                <p className="text-[11px] text-muted-foreground mt-0.5">Get help with Railor Pay APIs, SDKs, webhooks, and debugging</p>
              </div>
              <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 border-border text-muted-foreground">
                Beta
              </Badge>
            </div>
            {usageStats && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>
                        {usageStats.unlimited ? (
                          "Unlimited usage"
                        ) : (
                          `Usage: ${usageStats.hourlyUsed} / ${usageStats.hourlyLimit} this hour · ${usageStats.dailyUsed} / ${usageStats.dailyLimit} today`
                        )}
                      </span>
                      <Info className="w-3.5 h-3.5" />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-xs">
                    <p className="text-xs">
                      {usageStats.unlimited ? (
                        "You have unlimited access to the AI Assistant."
                      ) : (
                        "To keep the assistant fast and reliable, usage is limited during beta. Limits reset automatically."
                      )}
                    </p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </header>

          {/* Main Content */}
          <main className="flex-1 overflow-auto">
            <div className="max-w-4xl mx-auto px-6 py-6">
              {/* Empty State with Quick Actions */}
              {messages.length === 0 && (
                <div className="space-y-6">
                  {/* Intro Text */}
                  <div className="space-y-2">
                    <h2 className="text-lg font-semibold text-foreground">Railor Pay Developer Assistant</h2>
                    <p className="text-sm text-muted-foreground">
                      Get help with Railor Pay APIs, SDK usage, webhooks, and debugging payment issues.
                    </p>
                  </div>

                  {/* Quick Actions */}
                  <div>
                    <h3 className="text-sm font-medium text-foreground mb-3">Quick actions</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {quickActions.map((action, index) => {
                        const Icon = action.icon;
                        return (
                          <Button
                            key={index}
                            variant="outline"
                            className="justify-start h-auto py-3 px-4 text-left hover:bg-accent"
                            onClick={() => handleQuickAction(action.prompt)}
                          >
                            <Icon className="w-4 h-4 mr-3 text-muted-foreground flex-shrink-0" />
                            <span className="text-sm">{action.label}</span>
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Messages Container */}
              {messages.length > 0 && (
                <div className="space-y-6 pb-32">
                  {messages.map((message) => (
                    <div
                      key={message.id}
                      className={`group flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                      {/* Assistant Message */}
                      {message.role === "assistant" && (
                        <div className="flex gap-3 max-w-[85%] md:max-w-[80%]">
                          <div className="w-6 h-6 rounded border border-border/50 bg-muted/30 flex items-center justify-center flex-shrink-0 mt-0.5">
                            <Code2 className="w-3.5 h-3.5 text-muted-foreground" />
                          </div>
                          <div className="flex-1 min-w-0 space-y-2">
                            <div className="text-sm text-foreground/90 leading-relaxed">
                              <ReactMarkdown
                                components={{
                                  h1: ({ node, ...props }) => (
                                    <h1 className="text-lg font-bold mt-6 mb-3 text-foreground tracking-tight" {...props} />
                                  ),
                                  h2: ({ node, ...props }) => (
                                    <h2 className="text-base font-bold mt-5 mb-2 text-foreground tracking-tight" {...props} />
                                  ),
                                  h3: ({ node, ...props }) => (
                                    <h3 className="text-sm font-bold mt-4 mb-2 text-foreground" {...props} />
                                  ),
                                  ul: ({ node, ...props }) => (
                                    <ul className="list-disc list-outside ml-4 my-3 space-y-1.5 text-muted-foreground" {...props} />
                                  ),
                                  ol: ({ node, ...props }) => (
                                    <ol className="list-decimal list-outside ml-4 my-3 space-y-1.5 text-muted-foreground" {...props} />
                                  ),
                                  li: ({ node, ...props }) => (
                                    <li className="pl-1" {...props} />
                                  ),
                                  p: ({ node, ...props }) => (
                                    <p className="my-3 last:mb-0" {...props} />
                                  ),
                                  code: ({ node, inline, className, children, ...props }: any) => {
                                    const codeString = String(children).replace(/\n$/, "");
                                    const isPromptBlock = className?.includes("language-prompt") ||
                                      codeString.includes("COPY INTO CURSOR");

                                    if (inline) {
                                      return (
                                        <code className="bg-secondary px-1.5 py-0.5 rounded-[4px] text-[13px] font-mono text-foreground border border-border/50" {...props}>
                                          {children}
                                        </code>
                                      );
                                    }

                                    // GUARD: Never render single-token code blocks
                                    // If it's a single word/token without spaces or newlines, convert to inline code
                                    const trimmed = codeString.trim();
                                    if (!trimmed.includes(' ') && !trimmed.includes('\n') && trimmed.length > 0 && trimmed.length < 50) {
                                      // Check if it's a valid short command (like "npm", "pip")
                                      const validShortCommands = ['npm', 'pip', 'yarn', 'pnpm', 'bun'];
                                      if (!validShortCommands.includes(trimmed.toLowerCase())) {
                                        // Single token - render as inline code instead
                                        return (
                                          <code className="bg-secondary px-1.5 py-0.5 rounded-[4px] text-[13px] font-mono text-foreground border border-border/50" {...props}>
                                            {trimmed}
                                          </code>
                                        );
                                      }
                                    }

                                    let promptContent = codeString;
                                    if (isPromptBlock) {
                                      promptContent = codeString.replace(/^COPY INTO CURSOR:\s*/i, "").trim();
                                    }

                                    return (
                                      <div className="relative group/code my-4 rounded-lg overflow-hidden border border-border/50 shadow-sm">
                                        <div className="absolute right-3 top-3 z-10 opacity-0 group-hover/code:opacity-100 transition-opacity">
                                          <Button
                                            variant="secondary"
                                            size="sm"
                                            className="h-7 px-2 text-xs gap-1.5 bg-background/80 backdrop-blur hover:bg-background border shadow-sm"
                                            onClick={() => copyToClipboard(isPromptBlock ? promptContent : codeString, message.id + codeString.slice(0, 20))}
                                          >
                                            {copiedId === message.id + codeString.slice(0, 20) ? (
                                              <>
                                                <Check className="w-3 h-3 text-green-500" />
                                                <span className="text-green-600">Copied</span>
                                              </>
                                            ) : (
                                              <>
                                                <Copy className="w-3 h-3" />
                                                <span>{isPromptBlock ? "Copy Prompt" : "Copy"}</span>
                                              </>
                                            )}
                                          </Button>
                                        </div>
                                        <div className="bg-muted/30 px-4 py-2 border-b border-border/40 flex items-center gap-2">
                                          <div className="flex gap-1.5">
                                            <div className="w-2.5 h-2.5 rounded-full bg-border/60" />
                                            <div className="w-2.5 h-2.5 rounded-full bg-border/60" />
                                            <div className="w-2.5 h-2.5 rounded-full bg-border/60" />
                                          </div>
                                          <span className="text-xs text-muted-foreground font-medium ml-2">
                                            {isPromptBlock ? "Cursor Prompt" : "Code"}
                                          </span>
                                        </div>
                                        <div className="bg-background p-4 overflow-x-auto">
                                          <pre className="text-sm font-mono leading-relaxed text-foreground">
                                            <code {...props}>{children}</code>
                                          </pre>
                                        </div>
                                      </div>
                                    );
                                  },
                                }}
                              >
                                {sanitizeCodeBlocks(message.content)}
                              </ReactMarkdown>
                            </div>

                            {/* Action Row */}
                            <div className="flex items-center gap-2 pt-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity duration-200">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground gap-1.5"
                                onClick={() => copyToClipboard(message.content, message.id)}
                              >
                                {copiedId === message.id ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                Copy full response
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* User Message */}
                      {message.role === "user" && (
                        <div className="max-w-[70%]">
                          <div className="bg-muted rounded-lg px-4 py-2.5 border border-border/50">
                            <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground">
                              {message.content}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Thinking Indicator */}
                  {isLoading && (
                    <div className="flex justify-start">
                      <div className="flex gap-3 max-w-[85%]">
                        <div className="w-6 h-6 rounded border border-border/50 bg-muted/30 flex items-center justify-center flex-shrink-0 mt-0.5">
                          <Loader2 className="w-3.5 h-3.5 text-muted-foreground animate-spin" />
                        </div>
                        <div className="flex items-center gap-2 mt-1.5">
                          <span className="text-xs text-muted-foreground">Thinking...</span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>
          </main>

          {/* Input Area - Using ArcAskBar */}
          <ArcAskBar 
            mode="assistant" 
            onMessagesChange={(newMessages) => {
              // Sync messages from ArcAskBar to local state
              setMessages(newMessages);
              // Refetch usage stats after message update
              if (hasPremium) {
                refetchUsage();
              }
            }}
            onLoadingChange={(loading) => {
              setIsLoading(loading);
            }}
          />
        </div>
      </div>
    </SidebarProvider>
  );
}
