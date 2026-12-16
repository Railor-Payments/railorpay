import "./pay-footer.css";
import { ArrowUpRight } from "lucide-react";

const question = encodeURIComponent("Using https://pay.railor.xyz/docs, explain how to accept stablecoin payments with Railor Pay, including processing fees and network requirements.");
const icons = ["claude-color","openai","gemini-color","perplexity-color"];
const assistants = [["Claude","https://claude.ai/new?q="],["ChatGPT","https://chatgpt.com/?q="],["Gemini","https://gemini.google.com/app?q="],["Perplexity","https://www.perplexity.ai/search?q="]];
export function Footer() {
  return <footer className="rp-end">
    <div className="pay-width">
      <div className="rp-ask"><strong>Explore Railor Pay with AI</strong>
        {assistants.map(([name,url],index)=><a key={name} target="_blank" rel="noreferrer" href={url+question}><img src={"/brand/"+icons[index]+".svg"} alt="" width="19" height="19"/>Ask {name} <ArrowUpRight size={16}/></a>)}
      </div>
      <div className="end-columns"><a href="/" aria-label="Railor Pay home"><img src="/brand/railor-pay.svg" width="152" height="34" alt="Railor Pay"/></a>
      <nav aria-label="Footer">
        <div><b>Payments</b><a href="/#product">Features</a><a href="/#why">Why Railor Pay</a><a href="/#transfers">Checkout demo</a><a href="/#white-label">White-label checkout</a><a href="/pricing">Pricing</a><a href="/tools/payment-fee-calculator">Fee calculator</a></div>
        <div><b>Developers</b><a href="/docs">API reference</a><a href="/#integration">SDKs</a><a href="/#videos">Walkthroughs</a><a href="/guides/accept-usdc-payments">Accept USDC</a><a href="/llms.txt">Markdown index</a></div>
        <div><b>Merchants</b><a href="/login">Sign in</a><a href="/dashboard">Dashboard</a><a href="/dashboard/bridge">Bridge USDC</a><a href="/compare/nowpayments">Compare NOWPayments</a></div>
        <div><b>Network</b><a href="https://www.railor.xyz">Railor ↗</a><a href="https://docs.arc.io">Arc ↗</a><a href="https://developers.circle.com/cctp">Circle CCTP ↗</a></div>
      </nav></div>
      <div className="end-legal"><span>© {new Date().getFullYear()} Railor Pay · Formerly ArcPay Systems</span><a href="/legal/privacy">Privacy</a><a href="/legal/terms">Terms</a><a href="/legal/refunds">Refunds</a><a href="/#contact">Contact us</a><a href="/docs">Documentation</a></div>
      <p className="end-note">Railor Pay provides checkout software for stablecoin payments on Arc. Customers approve payments in their wallets. Network and bridge fees may apply. Check the receiving address, asset and network before confirming a transfer.</p>
    </div>
    <div className="rail-coast" aria-hidden="true">
      <img loading="lazy" src="/brand/rail-coast.webp" width="2172" height="724" alt=""/>
      <span>Railor Pay</span>
    </div>
  </footer>
}
