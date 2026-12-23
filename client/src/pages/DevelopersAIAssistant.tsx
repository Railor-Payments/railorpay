import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { Code2, CreditCard, Package, TestTube, Webhook, Wrench } from "lucide-react";
import { Answer } from "@/components/Answer";
import { ArcAskBar, type Message } from "@/components/ArcAskBar";
import { Page } from "@/components/desk/Page";
import { PremiumOffer } from "@/components/desk/Premium";
import { CopyButton, Pane, RowsWait } from "@/components/desk/parts";
import { Track } from "@/components/rail/Track";
import { useMerchantPremium } from "@/hooks/useMerchantPremium";

interface UsageStats {
  hourlyUsed: number;
  hourlyLimit: number;
  hourlyResetAt: number;
  dailyUsed: number;
  dailyLimit: number;
  dailyResetAt: number;
  unlimited?: boolean;
}

const quickActions = [
  { label: "Create a payment with the API", prompt: "How do I create a payment using the Railor Pay API?", icon: CreditCard },
  { label: "Generate a payment link", prompt: "How do I generate a payment link for my customers?", icon: Code2 },
  { label: "Verify a webhook signature", prompt: "How do I verify webhook signatures in my application?", icon: Webhook },
  { label: "Debug a failed transaction", prompt: "How do I debug a failed payment transaction?", icon: Wrench },
  { label: "Set up subscriptions", prompt: "How do I set up recurring subscriptions with Railor Pay?", icon: Package },
  { label: "Test the SDK on my computer", prompt: "How do I test the Railor Pay SDK in my local development environment?", icon: TestTube },
];

export default function DevelopersAIAssistant() {
  const { premium, isLoading: premiumLoading } = useMerchantPremium();
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [ask, setAsk] = useState<{ text: string } | null>(null);
  const end = useRef<HTMLDivElement>(null);

  const hasPremium = premium?.isPremium && (premium.plan === "premium" || premium.plan === "enterprise");
  const { data: usage, refetch: refetchUsage } = useQuery<UsageStats>({
    queryKey: ["/api/ai/usage"],
    refetchInterval: 30000, // Refetch every 30 seconds
    enabled: hasPremium,
  });

  useEffect(() => { if (messages.length) end.current?.scrollIntoView({ block: "end" }); }, [messages, isLoading]);

  if (premiumLoading) return <Page title="AI assistant"><Pane flush><RowsWait/></Pane></Page>;
  if (!hasPremium) return <Page title="AI assistant"><PremiumOffer title="Ask while you build.">The assistant answers questions about the API, the SDKs and webhooks, with code you can copy.</PremiumOffer></Page>;

  return <Page title="AI assistant" width="narrow" className="talk">
    {!messages.length ? <section className="talk-start">
      <h2>What are you building?</h2>
      <div className="tiles" style={{ "--tile": "250px" } as CSSProperties}>{quickActions.map(({ label, prompt, icon: Icon }) =>
        <button type="button" key={label} onClick={() => setAsk({ text: prompt })}><Icon className="w-5 text-[var(--text-3)]"/><b>{label}</b></button>)}</div>
    </section> : <div className="ask-thread" aria-live="polite">
      {messages.map(message => <div key={message.id} data-role={message.role}>
        {message.role === "assistant" ? <><Answer>{message.content}</Answer><CopyButton text={message.content} label="Copy answer" variant="ghost"/></> : <p className="whitespace-pre-wrap">{message.content}</p>}
      </div>)}
      {isLoading && <div role="status" aria-label="Thinking"><Track count={12} run/></div>}
    </div>}
    <div ref={end}/>
    <div className="talk-bar">
      <ArcAskBar mode="assistant" ask={ask} onLoadingChange={setIsLoading} onMessagesChange={next => { setMessages(next); void refetchUsage(); }}/>
      {usage && <p>{usage.unlimited ? "Unlimited questions" : `${usage.hourlyUsed} of ${usage.hourlyLimit} questions this hour, ${usage.dailyUsed} of ${usage.dailyLimit} today`}</p>}
    </div>
  </Page>;
}
