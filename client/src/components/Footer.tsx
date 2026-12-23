import { ArrowUpRight } from "lucide-react";
import "@/styles/site.css";

const question = encodeURIComponent("Using https://pay.railor.xyz/docs, explain how to accept stablecoin payments with Railor Pay, including processing fees and network requirements.");
const assistants = [
  ["Claude", "https://claude.ai/new?q=", "claude-color"],
  ["ChatGPT", "https://chatgpt.com/?q=", "openai"],
  ["Gemini", "https://gemini.google.com/app?q=", "gemini-color"],
  ["Perplexity", "https://www.perplexity.ai/search?q=", "perplexity-color"],
];
const columns: [string, [string, string][]][] = [
  ["Payments", [["/#product", "Features"], ["/#why", "Why Railor Pay"], ["/#transfers", "Checkout demo"], ["/#white-label", "White-label checkout"], ["/#compare", "Compare gateways"], ["/pricing", "Pricing"], ["/tools/payment-fee-calculator", "Fee calculator"]]],
  ["Developers", [["/docs", "API reference"], ["/#integration", "SDKs"], ["/#videos", "Walkthroughs"], ["/guides/accept-usdc-payments", "Accept USDC"], ["/llms.txt", "Markdown index"]]],
  ["Merchants", [["/login", "Sign in"], ["/dashboard", "Dashboard"], ["/dashboard/bridge", "Bridge USDC"], ["/compare/nowpayments", "Compare NOWPayments"]]],
  ["Network", [["https://www.railor.xyz", "Railor"], ["https://docs.arc.io", "Arc"], ["https://developers.circle.com/cctp", "Circle CCTP"]]],
];

export function Footer() {
  return <footer className="foot">
    <div className="foot-art" aria-hidden="true"><img loading="lazy" src="/brand/scene/night.webp" width="2200" height="1238" alt=""/></div>
    <div className="wrap">
      <div className="foot-ask"><strong>Ask an assistant about Railor Pay</strong>
        <div>{assistants.map(([name, url, icon]) => <a key={name} target="_blank" rel="noreferrer" href={url + question}>
          <img src={"/brand/" + icon + ".svg"} alt="" width="18" height="18"/>{name}<ArrowUpRight size={15}/></a>)}</div>
      </div>
      <nav className="foot-nav" aria-label="Footer">
        <a className="foot-logo" href="/" aria-label="Railor Pay home"><img src="/brand/railor-pay-light.svg" width="168" height="38" alt="Railor Pay"/></a>
        {columns.map(([title, items]) => <div key={title}><b>{title}</b>
          {items.map(([href, label]) => <a key={href} href={href}>{label}{href.startsWith("http") && <ArrowUpRight size={14} aria-hidden/>}</a>)}
        </div>)}
      </nav>
      <div className="foot-legal"><span>© {new Date().getFullYear()} Railor Pay · Formerly ArcPay Systems</span><a href="/legal/privacy">Privacy</a><a href="/legal/terms">Terms</a><a href="/legal/refunds">Refunds</a><a href="/#contact">Contact us</a><a href="/docs">Documentation</a></div>
      <p className="foot-note">Railor Pay provides checkout software for stablecoin payments on Arc. Customers approve payments in their wallets. Network and bridge fees may apply. Check the receiving address, asset and network before confirming a transfer.</p>
    </div>
  </footer>;
}
