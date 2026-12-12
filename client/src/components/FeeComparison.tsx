import "./rates.css";
import { Fragment, useState } from "react";
import { ArrowUpRight, Check, ChevronDown } from "lucide-react";
import { PLATFORM_FEE_BPS } from "@shared/checkoutFee";

type Provider = { name: string; logo: string; bps: number; fixed?: number; rate: string; basis: string; pricing?: string; tools: string; docs?: string };
const providers: Provider[] = [
  { name: "Railor Pay", logo: "/brand/railor-pay-mark.svg", bps: PLATFORM_FEE_BPS, rate: (PLATFORM_FEE_BPS / 100) + "%", basis: "Flat platform fee", tools: "Branded checkout, payment links, invoices, QR and signed webhooks on Arc" },
  { name: "NOWPayments", logo: "/brand/gateways/nowpayments.ico", bps: 100, rate: "1%", basis: "Advertised service fee", pricing: "https://nowpayments.io/pricing", tools: "Invoices, API, subscriptions and commerce plugins", docs: "https://nowpayments.io/pricing" },
  { name: "BitPay", logo: "/brand/gateways/bitpay.png", bps: 200, fixed: 25, rate: "2% + $0.25", basis: "Under $500k per month", pricing: "https://www.bitpay.com/pricing", tools: "Email billing, retail tools, fiat settlement and merchant API", docs: "https://developer.bitpay.com/" },
  { name: "CoinGate", logo: "/brand/gateways/coingate.png", bps: 100, rate: "1%", basis: "Standard plan", pricing: "https://support.coingate.com/hc/en-us/articles/4402499595794-What-fees-do-I-have-to-pay-when-I-use-CoinGate-services", tools: "Hosted checkout, email invoicing, API and commerce plugins", docs: "https://coingate.com/pricing" },
  { name: "Cryptomus", logo: "/brand/gateways/cryptomus.ico", bps: 200, rate: "2%", basis: "New accounts · from 0.4% by agreement", pricing: "https://cryptomus.com/fees/payment", tools: "Hosted invoices, static addresses, recurring payments and webhooks", docs: "https://doc.cryptomus.com/" },
  { name: "OxaPay", logo: "/brand/gateways/oxapay.png", bps: 150, rate: "1.5%", basis: "Invoice or link · from 0.4% by agreement", pricing: "https://oxapay.com/pricing", tools: "Payment links, merchant invoice API, static addresses and white-label checkout", docs: "https://oxapay.com/pricing" },
];
const features = ["Invoices","Payment API","Webhooks"];
// Webhook documentation and optional branding source for each provider.
const sources: Record<string, [string,string?]> = {
  "Railor Pay":["/docs","/#white-label"],
  NOWPayments:["https://nowpayments.io/help/what-is/what-is-ipn","https://nowpayments.io/blog/how-to-set-up-nowpayments-integrations"],
  BitPay:["https://developer.bitpay.com/docs/invoice-webhooks"],
  CoinGate:["https://developer.coingate.com/reference/api-callbacks","https://support.coingate.com/hc/en-us/sections/22845770540572-Creating-and-managing-invoices"],
  Cryptomus:["https://doc.cryptomus.com/merchant-api/payments/resend-webhook","https://cryptomus.com/white_label"],
  OxaPay:["https://docs.oxapay.com/webhook","https://oxapay.com/pricing"]
};


const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 3 });
const usd = (amount: number) => money.format(amount);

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
  const [expanded, expand] = useState<string[]>([]);
  const [tools, showTools] = useState(false);
  const ticket = Number(amount);
  const count = Number(orders);
  const valid = Number.isInteger(ticket) && ticket >= 1 && ticket <= 10000 &&
    Number.isInteger(count) && count >= 1 && count <= 1000;
  const rows = providers.map(p => quote(p, ticket, count)).sort((a,b) => a.fee - b.fee);
  const own = rows.find(p => p.name === "Railor Pay")!;
  const volume = ticket * count;
  const maxFee = Math.max(...rows.map(p => p.fee));

  return <section id="fees" className="pay-width rate-sheet">
    <p className="pay-label">Gateway comparison</p>
    <h2>How much do you keep?</h2>
    <div className="rate-panel">
      <div className="rate-calc">
        <div className="rate-inputs">
          <label>Average payment<span>$<input type="number" inputMode="numeric" min="1" max="10000" value={amount}
            onChange={e => setAmount(e.target.value)} aria-label="Average payment in USD" />USD</span></label>
          <label>Payments per month<span><input type="number" inputMode="numeric" min="1" max="1000" value={orders}
            onChange={e => setOrders(e.target.value)} /></span></label>
        </div>
        <div className="rate-total" aria-live="polite">
          {valid ? <>Monthly payout with Railor Pay
            <strong key={volume}>{usd(volume - own.monthly)}</strong>
            <span>{usd(volume)} in sales · {usd(own.monthly)} in fees</span></>
            : <span>Enter a whole dollar amount from $1 to $10,000 and 1 to 1,000 payments.</span>}
        </div>
      </div>
      <div className="rate-includes"><b>Included with Railor Pay</b>{["Payment links","Invoices","QR codes","Branded checkout","API","Signed webhooks"].map(f=>
        <span key={f}><Check size={14} strokeWidth={3}/>{f}</span>)}</div>
      <div className="rate-meta">
        <div role="group" aria-label="Comparison view">
          <button aria-pressed={!tools} onClick={()=>showTools(false)}>Fees</button>
          <button aria-pressed={tools} onClick={()=>showTools(true)}>Features</button>
        </div>
        <button aria-expanded={expanded.length===providers.length} onClick={()=>expand(expanded.length===providers.length?[]:providers.map(p=>p.name))}>
          {expanded.length===providers.length?"Hide details":"Show details"} <ChevronDown size={15}/>
        </button>
      </div>
      {(tools || valid) && <table className={tools?"tool-view":""}>
        <caption className="sr-only">{tools?"Documented checkout features":"Monthly processing costs for "+count+" payments of "+usd(ticket)}</caption>
        <thead><tr>{(tools?["Provider",...features,"Checkout tools"]:["Provider","Rate","Fee per payment","Monthly fees","Monthly payout"]).map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{rows.map(p=>{
          const open=expanded.includes(p.name);
          const railor=p.name===own.name;
          const branding=sources[p.name][1];
          return <Fragment key={p.name}>
            <tr className={railor?"rate-own":""}>
              <th scope="row"><button aria-expanded={open} onClick={()=>expand(open?expanded.filter(n=>n!==p.name):[...expanded,p.name])}>
                <img src={p.logo} width="26" height="26" alt=""/>{p.name}<ChevronDown size={15}/>
              </button></th>
              {tools ? <>{features.map((feature,index)=>{
                const url=index===2?sources[p.name][0]:p.docs||"/docs";
                return <td key={feature} data-key={feature}>
                  <a className="rate-tick" href={url} target="_blank" rel="noreferrer" aria-label={p.name+" supports "+feature+". Open source"}><Check size={16} strokeWidth={2.6}/></a>
                </td>
              })}<td className="rate-tools" data-key="Checkout tools">{p.tools}</td></> : <>
                <td data-key="Rate">{p.rate}<small>{p.basis}</small></td>
                <td data-key="Per payment">{usd(p.fee)}</td>
                <td data-key="Monthly fees"><div className="rate-cost">{usd(p.monthly)}
                  <div aria-hidden="true"><i style={{transform:"scaleX("+p.fee/maxFee+")"}} /></div>
                </div></td>
                <td data-key="Monthly payout"><b>{usd(volume-p.monthly)}</b>
                  <small>{railor?"After processing":usd(p.monthly-own.monthly)+" less than Railor Pay"}</small>
                </td>
              </>}
            </tr>
            {open&&<tr className="rate-more"><td colSpan={5}><div>
              <section><b>Pricing basis</b>{p.basis}{p.name==="BitPay" && ". High-risk industries may pay more."}</section>
              {tools ? <section><b>Processing rate</b>{p.rate}</section> : <section><b>Checkout tools</b>{p.tools}</section>}
              <section><a href={p.pricing||"/pricing"}>Pricing <ArrowUpRight size={14}/></a><a href={p.docs||"/docs"}>Features <ArrowUpRight size={14}/></a>
              {branding && <a href={branding}>Branding <ArrowUpRight size={14}/></a>}</section>
            </div></td></tr>}
          </Fragment>;
        })}</tbody>
      </table>}
    </div>
    <p className="rate-note">{tools ? "Select a checkmark to open the provider’s documentation. Webhooks include callbacks and instant payment notifications. Expand a provider for pricing and documentation." :
      "Estimates use the published rates shown for identical USD-equivalent payments. Network, conversion and withdrawal costs are excluded. Negotiated rates and rounding can change payouts. Select a provider for pricing sources."}</p>
  </section>;
}
