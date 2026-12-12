import "./rates.css";
import { Fragment } from "react";
import { useState } from "react";
import { ArrowUpRight, Check } from "lucide-react";
import { PLATFORM_FEE_BPS } from "@shared/checkoutFee";

type Provider = { name: string; logo?: string; bps: number | null; fixed?: number; rate: string; basis: string; pricing?: string; tools: string; docs?: string };
const providers: Provider[] = [
  { name: "Railor Pay", logo: "/brand/railor-pay-mark.svg", bps: PLATFORM_FEE_BPS, rate: (PLATFORM_FEE_BPS / 100) + "%", basis: "Flat platform fee", tools: "Branded checkout, payment links, invoices, QR and signed webhooks on Arc" },
  { name: "NOWPayments", logo: "/brand/gateways/nowpayments.ico", bps: 100, rate: "1%", basis: "Advertised service fee", pricing: "https://nowpayments.io/pricing", tools: "Invoices, API, subscriptions and commerce plugins", docs: "https://nowpayments.io/pricing" },
  { name: "BitPay", logo: "/brand/gateways/bitpay.png", bps: 200, fixed: 25, rate: "2% + $0.25", basis: "Under $500k per month", pricing: "https://www.bitpay.com/pricing", tools: "Email billing, retail tools, fiat settlement and merchant API", docs: "https://developer.bitpay.com/" },
  { name: "CoinGate", logo: "/brand/gateways/coingate.png", bps: 100, rate: "1%", basis: "Standard plan", pricing: "https://support.coingate.com/hc/en-us/articles/4402499595794-What-fees-do-I-have-to-pay-when-I-use-CoinGate-services", tools: "Hosted checkout, email invoicing, API and commerce plugins", docs: "https://coingate.com/pricing" },
  { name: "CoinPayments", logo: "/brand/gateways/coinpayments.webp", bps: null, rate: "Ask for a quote", basis: "No public flat rate confirmed", pricing: "https://www.coinpayments.net/faq", tools: "Hosted invoice API and embedded Buy Now buttons", docs: "https://docs.coinpayments.net/api/invoices/" },
  { name: "Cryptomus", logo: "/brand/gateways/cryptomus.ico", bps: 200, rate: "2%", basis: "New accounts · from 0.4% by agreement", pricing: "https://cryptomus.com/fees/payment", tools: "Hosted invoices, static addresses, recurring payments and webhooks", docs: "https://doc.cryptomus.com/" },
  { name: "OxaPay", logo: "/brand/gateways/oxapay.png", bps: 150, rate: "1.5%", basis: "Invoice or link · from 0.4% by agreement", pricing: "https://oxapay.com/pricing", tools: "Payment links, merchant invoice API, static addresses and white-label checkout", docs: "https://oxapay.com/pricing" },
];
const features = ["Invoices","Payment API","Webhooks","Branding"];
// Evidence for the notification and branding columns. An empty link means unconfirmed.
const sources: Record<string, [string,string?]> = {
  "Railor Pay":["/docs","/#white-label"],
  NOWPayments:["https://nowpayments.io/help/what-is/what-is-ipn","https://nowpayments.io/blog/how-to-set-up-nowpayments-integrations"],
  BitPay:["https://developer.bitpay.com/docs/invoice-webhooks"],
  CoinGate:["https://developer.coingate.com/reference/api-callbacks","https://support.coingate.com/hc/en-us/sections/22845770540572-Creating-and-managing-invoices"],
  CoinPayments:["https://docs.coinpayments.net/api/invoices/","https://docs.coinpayments.net/api/invoices/"],
  Cryptomus:["https://doc.cryptomus.com/merchant-api/payments/resend-webhook","https://cryptomus.com/white_label"],
  OxaPay:["https://docs.oxapay.com/webhook","https://oxapay.com/pricing"]
};
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function FeeComparison() {
  const [amount, setAmount] = useState(100);
  const [expanded,expand] = useState<string[]>([]);
  const [tools,showTools]=useState(false);
  const railor = Math.round(amount * PLATFORM_FEE_BPS / 100);
  return <section id="fees" className="rate-sheet">
    <p className="pay-label">Gateway comparison</p>
    <h2>What stays in your wallet?</h2>
    <div className="rate-panel">
      <div className="rate-head">
        <div>Payment amount<div role="group" aria-label="Example payment amount">{[100,1000,10000].map(value=>
          <button key={value} aria-pressed={value===amount} onClick={()=>setAmount(value)}>{usd.format(value).replace(".00","")}</button>)}</div></div>
        <div aria-live="polite">With Railor Pay you keep <strong key={amount}>{usd.format(amount-railor/100)}</strong></div>
      </div>
      <div className="included"><b>Railor Pay includes</b>{["Payment links","Invoices","QR codes","Branded checkout","API","Signed webhooks"].map(item=><span key={item}><Check size={15} aria-hidden="true"/>{item}</span>)}</div>
      <div className="rate-meta"><div role="group" aria-label="Comparison type">
        <button aria-pressed={!tools} onClick={()=>showTools(false)}>Fees</button>
        <button aria-pressed={tools} onClick={()=>showTools(true)}>Features</button>
      </div><button aria-expanded={expanded.length===providers.length} onClick={()=>expand(expanded.length===providers.length?[]:providers.map(p=>p.name))}>{expanded.length===providers.length?"Hide details −":"Show details +"}</button></div>
      <table className={tools?"tool-view":""}>
        <caption className="sr-only">{tools?"Documented checkout features":"Processing costs for "+usd.format(amount)}</caption>
        <thead><tr>{(tools?["Provider",...features]:["Provider","Processing rate","Fee","You keep","Difference¹"]).map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{providers.map((p,i)=>{
          const cost=p.bps===null?null:Math.round(amount*p.bps/100+(p.fixed??0));
          const open=expanded.includes(p.name);
          return <Fragment key={p.name}>
            <tr className={i===0?"rate-own":""}>
              <th scope="row"><button aria-expanded={open} onClick={()=>expand(open?expanded.filter(n=>n!==p.name):[...expanded,p.name])}>
                <span>{open?"−":"+"}</span><img src={p.logo} width="24" height="24" alt=""/>{p.name}
              </button></th>
              {tools ? features.map((feature,index)=>{
                const url=[p.docs||"/docs",p.docs||"/docs",...sources[p.name]][index];
                return <td key={feature} data-key={feature}>{url?
                  <a className="rate-tick" href={url} target="_blank" rel="noreferrer" aria-label={p.name+" supports "+feature+". Open source"} title={"View "+feature+" source"}><Check size={16} strokeWidth={2.6}/></a>:
                  <span title="Not confirmed" aria-label="Not confirmed">—</span>}</td>
              }) : <>
              <td data-key="Rate">{p.rate}<small className="rate-basis">{p.basis}</small></td>
              <td data-key="Fee">{cost===null?"—":usd.format(cost/100)}</td>
              <td data-key="You keep"><b>{cost===null?"—":usd.format(amount-cost/100)}</b></td>
              <td data-key="Difference¹">{!i?<em>Reference</em>:cost===null?"—":(cost>railor?"+":"")+usd.format((cost-railor)/100)}</td></>}
            </tr>
            {open&&<tr className="rate-more"><td colSpan={5}><div>
              <div><b>Pricing basis</b>{p.basis}</div><div><b>Checkout tools</b>{p.tools}</div>
              <div><a href={p.pricing||"/pricing"}>Pricing <ArrowUpRight size={14}/></a><a href={p.docs||"/docs"}>Features <ArrowUpRight size={14}/></a></div>
            </div></td></tr>}
          </Fragment>;
        })}</tbody>
      </table>
    </div>
    <p className="rate-note">{tools ? "✓ Documented feature. Select a checkmark to open the source. A dash means we couldn’t confirm availability. Branding can range from adding a logo to a separate white-label product. Webhooks include payment callbacks and IPNs." : "¹ Difference compares processing fees with Railor Pay. These USD examples exclude network, conversion and withdrawal costs. A dash means no comparable public rate was confirmed. Volume, account type and negotiated terms can change your rate. Expand a row for sources."}</p>
  </section>;
}
