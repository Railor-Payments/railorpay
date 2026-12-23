import { useState, useRef, useEffect } from "react";
import { ArrowUp, Lock } from "lucide-react";
import { Track } from "@/components/rail/Track";
import "@/styles/ask.css";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useMerchantPremium } from "@/hooks/useMerchantPremium";
import { useAuth } from "@/hooks/useAuth";
import { useLocation } from "wouter";
import { Answer } from "@/components/Answer";

interface ArcAskBarProps {
  mode: "docs" | "assistant";
  className?: string;
  onMessagesChange?: (messages: Message[]) => void;
  onLoadingChange?: (isLoading: boolean) => void;
  /** Sends this question as if it was typed. A new object sends again. */
  ask?: { text: string } | null;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
}

/**
 * Shared ArcAskBar component for Docs and AI Assistant pages
 * 
 * Docs mode: Light AI, short answers, minimal UI, no chat history
 * Assistant mode: Full chat, longer responses, premium-only
 */
export function ArcAskBar({ mode, className = "", onMessagesChange, onLoadingChange, ask }: ArcAskBarProps) {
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

  const handleSend = (question = input.trim()) => {
    if (!question || assistMutation.isPending || !canUse) return;

    const userMessage: Message = {
      id: `msg-${Date.now()}-user`,
      role: "user",
      content: question,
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
    assistMutation.mutate(question);
  };

  useEffect(() => {
    if (ask) handleSend(ask.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask]);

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
    return <div className={`ask ask-gate ${className}`}>
      <p><Lock size={17}/>Railor Pay AI Assistant is available for Premium users.</p>
      <button type="button" className="btn" onClick={() => setLocation("/pricing")}>Upgrade to Premium</button>
    </div>;
  }

  // Loading state for premium check
  if (mode === "assistant" && premiumLoading) {
    return <div className={`ask ${className}`} role="status" aria-label="Loading assistant"><Track count={12} run/></div>;
  }

  // Docs mode: Show messages inline if present
  const showMessages = mode === "docs" && messages.length > 0;

  return <div className={`ask ${className}`}>
    {showMessages && <div className="ask-thread">
      {messages.map((message) => <div key={message.id} data-role={message.role}>
        {message.role === "assistant" ? <Answer>{message.content}</Answer> : <p>{message.content}</p>}
      </div>)}
      {assistMutation.isPending && <Track count={12} run/>}
    </div>}
    {limitMessage && <p className="ask-limit">{limitMessage}</p>}
    <div className="ask-box">
      <textarea ref={textareaRef} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={handleKeyDown} rows={1}
        aria-label={mode === "docs" ? "Ask a question about the docs" : "Ask the Railor Pay assistant"}
        placeholder={mode === "docs" ? "Ask a question…" : "Ask about Railor Pay APIs, SDKs, or debugging issues…"}
        disabled={assistMutation.isPending || !canUse}/>
      {mode === "docs" && <kbd>Ctrl I</kbd>}
      <button type="button" className="ask-send" aria-label="Send question" onClick={() => handleSend()} disabled={!input.trim() || assistMutation.isPending || !canUse}><ArrowUp size={18}/></button>
    </div>
    {/* Free user hint in docs mode */}
    {mode === "docs" && !hasPremium && merchant && <p className="ask-limit">Limited access for free users.{" "}
      <button type="button" className="text-link" onClick={() => setLocation("/pricing")}>Upgrade to Premium</button>{" "}for full AI assistance.</p>}
  </div>;
}
