import { useState } from "react";
import { ArrowUpRight, ArrowRight } from "lucide-react";
import { useLocation } from "wouter";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { TokenLogo } from "@/components/TokenLogo";
import { feeToolPath, payResources, resourcesReviewed } from "@/lib/payResources";
import { estimateFees } from "@/lib/feeEstimate";
import { PLATFORM_FEE_BPS } from "@shared/checkoutFee";
import NotFound from "./not-found";
import "./pay-resource.css";

function MonthlyCalculator() {
  const [amount, setAmount] = useState("100.00");
  const [orders, setOrders] = useState("100");
  const [currency, setCurrency] = useState("USDC");
  const result = estimateFees(amount, orders);
  const eachValid = !!estimateFees(amount, "1");
  const ordersValid = !!estimateFees("1", orders);
  return <section className="pr-calculator" aria-label="Processing fee estimate">
    <div className="pr-inputs">
      <div>
        <label htmlFor="amount">Payment subtotal</label>
        <div>
          <input id="amount" inputMode="decimal" autoComplete="off" value={amount} maxLength={19}
            aria-invalid={!eachValid} aria-describedby={!eachValid ? "pr-error" : undefined}
            onChange={e => setAmount(e.target.value.replace(",", "."))}/>
          <TokenLogo currency={currency} size={21}/>
          <select aria-label="Payment currency" value={currency} onChange={e => setCurrency(e.target.value)}>
            <option>USDC</option><option>EURC</option>
          </select>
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
      <dl>
        <div><dt>Fee per payment · {PLATFORM_FEE_BPS / 100}%</dt><dd>{result.perPayment} {currency}</dd></div>
        <div><dt>Net per payment</dt><dd>{result.perReceipt} {currency}</dd></div>
        <div><dt>Monthly sales</dt><dd>{result.gross} {currency}</dd></div>
        <div><dt>Monthly fees</dt><dd>{result.fees} {currency}</dd></div>
      </dl>
      <div className="pr-net">Monthly net receipts<strong>{result.total} {currency}</strong></div>
    </div> : <p id="pr-error" role="alert">
      {!eachValid && "Enter a positive subtotal with up to 12 digits and six decimal places. "}
      {!ordersValid && "Enter a whole payment count from 1 to 999,999 without leading zeros."}
    </p>}
    <small>Excludes network, conversion, bridge and withdrawal costs.</small>
  </section>;
}

export default function PayResource() {
  const [location] = useLocation();
  const path = location.replace(/\/$/, "");
  const article = payResources.find(item => item.path === path);
  if (!article) return <NotFound />;
  const tool = path === feeToolPath;
  const comparison = path.startsWith("/compare/");
  return <div className="pay-site">
    <a href="#pr-content" className="sr-only focus:not-sr-only">Skip to content</a>
    <Navbar />
    <main id="pr-content" className="pay-width pr-layout">
      <article>
        <p className="pay-label">{tool ? "Merchant tool" : comparison ? "Gateway comparison" : "Merchant guide"}</p>
        <h1>{article.title}</h1>
        <p className="pr-lede">{article.description}</p>
        <div className="pr-date">Reviewed <time dateTime={resourcesReviewed}>{new Date(resourcesReviewed).toLocaleDateString("en-US", {timeZone:"UTC", month:"long",day:"numeric",year:"numeric"})}</time>{comparison && " · Check current rates with each provider."}</div>
        {tool && <MonthlyCalculator />}
        {article.sections.map(({heading, paragraphs}) => <section className="pr-section" key={heading}>
          <h2>{heading}</h2>
          {paragraphs.map(p => <p key={p}>{p}</p>)}
        </section>)}
        <section className="pr-references">
          <h2>Sources and next steps</h2>
          {article.links.map(({href, label}) => <a key={href} href={href}>
            {label}{href.startsWith("/") ? <ArrowRight size={17} aria-hidden/> : <ArrowUpRight size={17} aria-hidden/>}
          </a>)}
        </section>
      </article>
      <nav className="pr-index" aria-label="Merchant resources">
        <a className="pr-tool" href={feeToolPath} aria-current={tool ? "page" : undefined}>
          Payment fee calculator <ArrowRight size={17} aria-hidden/>
        </a>
        {["guides", "compare"].map(group => <div key={group}>
          <strong>{group === "guides" ? "Merchant guides" : "Compare with Railor Pay"}</strong>
          {payResources.filter(item => item.path.startsWith("/" + group + "/")).map(item =>
            <a key={item.path} href={item.path} aria-current={path === item.path ? "page" : undefined}>
              {item.title.replace(/^Railor Pay vs /, "")}
            </a>)}
        </div>)}
      </nav>
    </main>
    <Footer />
  </div>;
}
