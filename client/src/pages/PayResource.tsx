import { useState } from "react";
import { ArrowUpRight, ArrowRight } from "lucide-react";
import { useLocation } from "wouter";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { providers } from "@/components/FeeComparison";
import { feeToolPath, payResources, resourcesReviewed } from "@/lib/payResources";
import { estimateFees } from "@/lib/feeEstimate";
import { PLATFORM_FEE_BPS } from "@shared/checkoutFee";
import NotFound from "./not-found";
import "@/styles/site.css";
import "@/styles/pages.css";

function MonthlyCalculator() {
  const [amount, setAmount] = useState("100.00");
  const [orders, setOrders] = useState("100");
  const [currency, setCurrency] = useState("USDC");
  const result = estimateFees(amount, orders);
  const eachValid = !!estimateFees(amount, "1");
  const ordersValid = !!estimateFees("1", orders);
  return <section className="calc" aria-label="Processing fee estimate">
    <div className="calc-in">
      <div>
        <label htmlFor="amount">Payment subtotal</label>
        <div>
          <input id="amount" inputMode="decimal" autoComplete="off" value={amount} maxLength={19}
            aria-invalid={!eachValid} aria-describedby={!eachValid ? "pr-error" : undefined}
            onChange={e => setAmount(e.target.value.replace(",", "."))}/>
          <div className="segs" role="group" aria-label="Payment currency">{["USDC", "EURC"].map(item =>
            <button key={item} type="button" aria-pressed={currency === item} onClick={() => setCurrency(item)}>{item}</button>)}</div>
        </div>
      </div>
      <div>
        <label htmlFor="orders">Payments per month</label>
        <div><input id="orders" inputMode="numeric" autoComplete="off" value={orders} maxLength={6}
          aria-invalid={!ordersValid} aria-describedby={!ordersValid ? "pr-error" : undefined}
          onChange={e => setOrders(e.target.value)}/></div>
      </div>
    </div>
    {result ? <div aria-live="polite" aria-atomic="true">
      <div className="calc-net">Monthly net receipts<strong className="num">{result.total} {currency}</strong></div>
      <dl className="num">
        <div><dt>Fee per payment · {PLATFORM_FEE_BPS / 100}%</dt><dd>{result.perPayment} {currency}</dd></div>
        <div><dt>Net per payment</dt><dd>{result.perReceipt} {currency}</dd></div>
        <div><dt>Monthly sales</dt><dd>{result.gross} {currency}</dd></div>
        <div><dt>Monthly fees</dt><dd>{result.fees} {currency}</dd></div>
      </dl>
    </div> : <p id="pr-error" role="alert">
      {!eachValid && "Enter a positive subtotal with up to 12 digits and six decimal places. "}
      {!ordersValid && "Enter a whole payment count from 1 to 999,999 without leading zeros."}
    </p>}
    <small>Excludes network, conversion, bridge and withdrawal costs.</small>
  </section>;
}

const guideArt: Record<string, string> = { "accept-usdc-payments": "slab", "arc-payments": "line", "cctp-settlement": "lamps", "crypto-payment-gateway-fees": "stack" };
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** Fee on one $1,000 order, from the same published rates as the pricing table. */
function Bill({ rival }: { rival: string }) {
  const pair = [providers[0], providers.find(item => item.name === rival)];
  if (!pair[1]) return null;
  const rows = pair.map(item => ({ name: item!.name, logo: item!.logo, fee: (1000 * item!.bps + (item!.fixed ?? 0) * 100) / 10_000 }));
  const most = Math.max(...rows.map(row => row.fee));
  return <div className="bill"><span>Processing fee on a $1,000 order</span>
    {rows.map(row => <div key={row.name}><span><img src={row.logo} alt=""/>{row.name}</span><b className="num">{dollars.format(row.fee)}</b>
      <i aria-hidden="true" style={{ "--n": row.fee / most } as React.CSSProperties}/></div>)}
  </div>;
}

export default function PayResource() {
  const [location] = useLocation();
  const path = location.replace(/\/$/, "");
  const article = payResources.find(item => item.path === path);
  if (!article) return <NotFound />;
  const tool = path === feeToolPath;
  const comparison = path.startsWith("/compare/");
  return <div className="site">
    <a href="#pr-content" className="sr-only focus:not-sr-only skip">Skip to content</a>
    <Navbar/>
    <main id="pr-content" className="page">
      <header className="open">
        <div className="open-text">
          <h1>{article.title}</h1>
          <p>{article.description}</p>
          <div className="open-meta"><span>Reviewed <time dateTime={resourcesReviewed}>{new Date(resourcesReviewed).toLocaleDateString("en-US", {timeZone:"UTC", month:"long",day:"numeric",year:"numeric"})}</time></span>{comparison && <span>Check current rates with each provider.</span>}</div>
        </div>
        <div className="open-art"><img src={"/brand/scene/" + (tool ? "stack" : comparison ? "signal" : guideArt[path.split("/").pop()!] ?? "switch") + ".webp"} alt=""/>
          {comparison && <Bill rival={article.title.replace(/^Railor Pay vs /, "")}/>}</div>
      </header>
      <div className="wrap read">
        <nav className="read-side" aria-label="Merchant resources">
          {["guides", "compare"].map(group => <div key={group}>
            <strong>{group === "guides" ? "Merchant guides" : "Compare with Railor Pay"}</strong>
            {payResources.filter(item => item.path.startsWith("/" + group + "/")).map(item =>
              <a key={item.path} href={item.path} aria-current={path === item.path ? "page" : undefined}>
                {item.title.replace(/^Railor Pay vs /, "")}
              </a>)}
          </div>)}
          <div><strong>Tools</strong><a href={feeToolPath} aria-current={tool ? "page" : undefined}>Payment fee calculator</a></div>
        </nav>
        <article className="read-body">
          {tool && <MonthlyCalculator/>}
          {article.sections.map(({heading, paragraphs}) => <section key={heading}>
            <h2>{heading}</h2>
            {paragraphs.map(p => <p key={p}>{p}</p>)}
          </section>)}
          <section className="read-links">
            <h2>Sources and next steps</h2>
            {article.links.map(({href, label}) => <a key={href} href={href}>
              {label}{href.startsWith("/") ? <ArrowRight size={17} aria-hidden/> : <ArrowUpRight size={17} aria-hidden/>}
            </a>)}
          </section>
        </article>
      </div>
    </main>
    <Footer/>
  </div>;
}
