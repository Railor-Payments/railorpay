import { useState } from "react";
import { ArrowRight, ArrowUpRight, Check, Link2, MousePointer2, Pause, Play, Wallet, FileText, MessagesSquare } from "lucide-react";
import { PaymentArt, examples } from "./PaymentArt";
import "./tour.css";
import "./journey.css";

const steps = [
  ["Create a checkout", "Set the amount and currency, then send a payment link or display a QR code."],
  ["Your customer pays", "The checkout shows the order, token and network. The customer approves the transfer in their wallet."],
  ["Match the receipt", "Railor Pay checks the transfer and updates the order. On a 100 USDC payment, you keep 99.50 USDC after the platform fee."]
];

function Diagram({ step }: { step: number }) {
  return <div className="journey-art" aria-hidden="true">
    {step === 0 ? <div className="journey-ui">
      <div><FileText/> New payment <small>#1048</small></div>
      <div className="journey-amount">100.00 <img src="/brand/usdc.svg" alt=""/> USDC</div>
      <b><Link2/> Create link</b>
      <MousePointer2 className="journey-pointer" fill="white"/>
      <span className="journey-toast"><Check/> Link copied</span>
    </div> : step === 1 ? <>
      <div className="journey-track"><Wallet/><i/><img src="/brand/arc-icon.png" alt=""/><i/><img src="/brand/railor-pay-mark.svg" alt=""/></div>
      <span className="journey-token"><img src="/brand/usdc.svg" alt=""/> 100 USDC</span>
      <span className="journey-caption">Customer wallet → Arc → Merchant</span>
    </> : <div className="journey-ui journey-receipt">
      <div><FileText/> Order #1048 <small><Check/> Paid</small></div>
      <strong>99.50 USDC</strong>
      <div>Payment <span>100.00 USDC</span></div>
      <div>Platform fee <span>0.50 USDC</span></div>
      <i/>
    </div>}
  </div>;
}

export function HowItWorks() {
  const [paused, setPaused] = useState(false);
  return <section className="journey" data-paused={paused}>
    <div className="pay-width">
      <div className="journey-problem">
        <div><p>The problem</p><h2>Which order was that payment for?</h2>
          <span>A wallet transfer gives you a transaction hash. Matching it to an invoice and a customer can mean searching through three different apps.</span></div>
        <div className="journey-match" aria-hidden="true">
          <span><MessagesSquare/>“Just sent it!”</span>
          <span><Wallet/>0x7a…e42b</span>
          <span><FileText/>Invoice #1048</span>
          <ArrowRight/><strong><Check/> Order #1048 · Paid</strong>
        </div>
        <div><p>The solution</p><h2>One checkout per order.</h2>
          <span>Send a link with the amount already set. Once the transfer is verified, you can see the order, fee and payout together.</span></div>
      </div>
      <div id="videos" className="journey-title">
        <h2>How Railor Pay works</h2>
        <button type="button" aria-label={paused?"Play walkthrough":"Pause walkthrough"} onClick={()=>setPaused(!paused)}>{paused?<Play size={17}/>:<Pause size={17}/>}</button>
      </div>
      <div className="journey-grid">{steps.map(([title,copy],i)=>
        <article key={title}><Diagram step={i}/><p>Step 0{i+1}</p><h3>{title}</h3><span>{copy}</span></article>
      )}</div>
      <a href="#transfers">Try a sample payment <ArrowRight size={18}/></a>
    </div>
  </section>;
}

export function DemoGallery() {
  return <section id="product" className="pay-width shop-grid">
    <p className="pay-label">Ways to get paid</p>
    <h2>At the counter, in a chat <br/>or inside your app.</h2>
    <div>{examples.map(item=>
      <a key={item.kind} href={item.href} className={"shop-tile shop-"+item.kind}>
        <h3>{item.title} <ArrowUpRight size={22}/></h3>
        <p>{item.copy}</p>
        <PaymentArt kind={item.kind}/>
      </a>
    )}</div>
  </section>;
}
