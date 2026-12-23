import { useState } from "react";
import { Figure } from "@/components/rail/Figure";
import { ArrowUpRight, Check } from "lucide-react";
import { PLATFORM_FEE_BPS } from "@shared/checkoutFee";

type Provider = { name: string; logo: string; bps: number; fixed?: number; rate: string; basis: string; pricing?: string; docs?: string };
export const providers: Provider[] = [
  { name: "Railor Pay", logo: "/brand/railor-pay-mark.svg", bps: PLATFORM_FEE_BPS, rate: (PLATFORM_FEE_BPS / 100) + "%", basis: "Flat platform fee" },
  { name: "NOWPayments", logo: "/brand/gateways/nowpayments.ico", bps: 100, rate: "1%", basis: "Advertised service fee", pricing: "https://nowpayments.io/pricing", docs: "https://nowpayments.io/pricing" },
  { name: "BitPay", logo: "/brand/gateways/bitpay.png", bps: 200, fixed: 25, rate: "2% + $0.25", basis: "Under $500k per month", pricing: "https://www.bitpay.com/pricing", docs: "https://developer.bitpay.com/" },
  { name: "CoinGate", logo: "/brand/gateways/coingate.png", bps: 100, rate: "1%", basis: "Standard plan", pricing: "https://support.coingate.com/hc/en-us/articles/4402499595794-What-fees-do-I-have-to-pay-when-I-use-CoinGate-services", docs: "https://coingate.com/pricing" },
  { name: "Cryptomus", logo: "/brand/gateways/cryptomus.ico", bps: 200, rate: "2%", basis: "New accounts · from 0.4% by agreement", pricing: "https://cryptomus.com/fees/payment", docs: "https://doc.cryptomus.com/" },
  { name: "OxaPay", logo: "/brand/gateways/oxapay.png", bps: 150, rate: "1.5%", basis: "Invoice or link · from 0.4% by agreement", pricing: "https://oxapay.com/pricing", docs: "https://oxapay.com/pricing" },
];
// Compare the displayed plan, including volume tiers, rather than negotiated quotes.
const features = ["Fee at or below 0.5%", "No fixed fee", "HMAC webhooks", "Wallet payout"];
type Evidence = { hmac: boolean; verification: string; webhook: string; payout: string; settlement: string };
const evidence: Record<string, Evidence> = {
  "Railor Pay": {
    hmac: true, verification: "HMAC-SHA256", webhook: "/docs#webhooks",
    payout: "Direct to wallet", settlement: "/docs#introduction",
  },
  NOWPayments: {
    hmac: true, verification: "HMAC-SHA512", webhook: "https://nowpayments.io/blog/nowpayments-api-explained-customize-your-payment-gateway",
    payout: "Forwarded to wallet", settlement: "https://nowpayments.io/help/about-nowpayments/about/what-are-your-fees",
  },
  CoinGate: {
    hmac: false, verification: "Order token", webhook: "https://developer.coingate.com/reference/api-callbacks",
    payout: "Weekly on Standard", settlement: "https://coingate.com/pricing",
  },
  OxaPay: {
    hmac: true, verification: "HMAC", webhook: "https://docs.oxapay.com/webhook",
    payout: "Auto-withdrawal option", settlement: "https://oxapay.com/merchant-service",
  },
  Cryptomus: {
    hmac: false, verification: "MD5 signature", webhook: "https://doc.cryptomus.com/merchant-api/payments/webhook",
    payout: "Business wallet balance", settlement: "https://doc.cryptomus.com/merchant-api/payouts/creating-payout",
  },
  BitPay: {
    hmac: true, verification: "Optional HMAC", webhook: "https://developer.bitpay.com/docs/api-integrations-additional-information",
    payout: "Daily, minimum applies", settlement: "https://www.bitpay.com/inc/legal/terms-of-use",
  },
};

function FeatureCells({ row, ticket }: { row: ReturnType<typeof quote>; ticket: number }) {
  const proof = evidence[row.name];
  const pricing = row.pricing || "/pricing";
  const cells = [
    { yes: row.fee <= ticket * 0.005, detail: row.rate, href: pricing },
    { yes: !row.fixed, detail: row.fixed ? usd(row.fixed / 100) : "No fixed fee", href: pricing },
    { yes: proof.hmac, detail: proof.verification, href: proof.webhook },
    { yes: false, detail: proof.payout, href: proof.settlement },
  ];
  return <>{cells.map(({yes, detail, href}, i) => (
    <td key={features[i]} data-key={features[i]}>
      <a className="rate-proof" href={href} title={detail} aria-label={row.name + " · " + features[i] + " · " + detail}>
        {yes ? <Check size={18} strokeWidth={2.4}/> : detail}
      </a>
    </td>
  ))}</>;
}

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 3 });
const usd = (amount: number) => money.format(amount);
const whole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usd2 = (amount: number) => whole.format(amount);
// Slider stops people would type: 7, 40, 150, 2500.
const nice = (value: number) => { const unit = value < 20 ? 1 : value < 200 ? 5 : value < 1000 ? 25 : 250; return Math.max(1, Math.round(value / unit) * unit); };

function quote(provider: Provider, ticket: number, count: number) {
  const volume = ticket * count;
  const bitpay = provider.name === "BitPay";
  const bps = bitpay && volume >= 500_000 ? (volume >= 1_000_000 ? 100 : 150) : provider.bps;
  const basis = bitpay && volume >= 500_000
    ? (volume >= 1_000_000 ? "$1M+ per month" : "$500k to under $1M per month")
    : provider.basis;
  const fee = (ticket * bps + (provider.fixed ?? 0) * 100) / 10_000;
  return { ...provider, basis, rate: bitpay ? bps / 100 + "% + $0.25" : provider.rate, fee, monthly: fee * count };
}

export function FeeComparison() {
  const [amount, setAmount] = useState("100");
  const [orders, setOrders] = useState("100");
  const [tools, showTools] = useState(false);
  const ticket = Number(amount);
  const count = Number(orders);
  const valid = Number.isInteger(ticket) && ticket >= 1 && ticket <= 10000 &&
    Number.isInteger(count) && count >= 1 && count <= 1000;
  const rows = providers.map(p => quote(p, ticket, count)).sort((a,b) => a.fee - b.fee);
  const own = rows.find(p => p.name === "Railor Pay")!;
  const volume = ticket * count;
  const maxFee = Math.max(...rows.map(p => p.fee));

  return <section id="fees" className="band rates"><div className="wrap">
    <div className="head"><h2 data-reveal-lines><span>How much</span><span>do you keep?</span></h2></div>
    <div className="keep">
      <div className="keep-inputs">
        <label className="field">Average payment, USD<input type="number" inputMode="numeric" min="1" max="10000" value={amount}
          onChange={e => setAmount(e.target.value)} aria-label="Average payment in USD" /></label>
        <input type="range" aria-label="Average payment slider" min="1" max="100" value={Math.sqrt(Math.min(10000, Math.max(1, ticket || 1)))} step="any"
          onChange={e => setAmount(String(nice(Number(e.target.value) ** 2)))} style={{ "--fill": Math.sqrt(Math.min(10000, Math.max(1, ticket || 1))) + "%" } as React.CSSProperties}/>
        <label className="field">Payments per month<input type="number" inputMode="numeric" min="1" max="1000" value={orders}
          onChange={e => setOrders(e.target.value)} /></label>
        <input type="range" aria-label="Payments per month slider" min="1" max="1000" value={Math.min(1000, Math.max(1, count || 1))}
          onChange={e => setOrders(String(nice(Number(e.target.value))))} style={{ "--fill": Math.min(1000, Math.max(1, count || 1)) / 10 + "%" } as React.CSSProperties}/>
      </div>
      <div className="keep-total" aria-live="polite">
        {valid ? <><span>Estimated monthly payout with Railor Pay</span>
          <strong><Figure value={volume - own.monthly} format={usd2}/></strong>
          <span className="num">{usd(volume)} in sales, {usd(own.monthly)} in fees</span></>
          : <span role="alert">Enter a whole dollar amount from $1 to $10,000 and 1 to 1,000 payments.</span>}
      </div>
    </div>
    <div className="rates-bar">
      <div className="segs" role="group" aria-label="Comparison view">
        <button type="button" aria-pressed={!tools} onClick={()=>showTools(false)}>Fees</button>
        <button type="button" aria-pressed={tools} onClick={()=>showTools(true)}>Features</button>
      </div>
      {tools && <span>Based on the rates shown</span>}
    </div>
    {valid && <table className={tools?"rate-table is-tools":"rate-table"}>
      <caption className="sr-only">{tools?"Documented checkout features":"Monthly processing costs for "+count+" payments of "+usd(ticket)}</caption>
      <thead><tr>{(tools?["Provider",...features]:["Provider","Rate","Fee per payment","Monthly fees","Monthly payout"]).map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{rows.map(p=>{
        const railor=p.name===own.name;
        return <tr key={p.name} className={railor?"is-own":undefined}>
            <th scope="row"><a href={tools ? p.docs || "/docs" : p.pricing || "/pricing"} aria-label={p.name + (tools ? " documentation" : " pricing")}>
              <img src={p.logo} width="26" height="26" alt=""/>{p.name}<ArrowUpRight size={15}/>
            </a></th>
            {tools ? <FeatureCells row={p} ticket={ticket}/> : <>
              <td data-key="Rate"><span className="num">{p.rate}</span><small>{p.basis}</small></td>
              <td data-key="Per payment" className="num">{usd(p.fee)}</td>
              <td data-key="Monthly fees"><div className="rate-cost num">{usd(p.monthly)}
                <i aria-hidden="true" style={{transform:"scaleX("+p.fee/maxFee+")"}} />
              </div></td>
              <td data-key="Monthly payout"><b className="num">{usd(volume-p.monthly)}</b>
                <small>{railor?"After processing":usd(p.monthly-own.monthly)+" less than Railor Pay"}</small>
              </td>
            </>}
        </tr>;
      })}</tbody>
    </table>}
    <ul className="included" aria-label="Included with Railor Pay">{["Payment links","Invoices","QR codes","Branded checkout","API","Signed webhooks"].map(f=>
      <li key={f}><Check size={16}/>{f}</li>)}</ul>
  </div></section>;
}
