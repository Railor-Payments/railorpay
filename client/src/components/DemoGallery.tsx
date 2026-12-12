import { useState } from "react";
import { ArrowRight, ArrowUpRight, Check, Pause, Play, Wallet, Clock3, LockKeyhole, LockKeyholeOpen, Settings2, MessageCircle, ScanLine, ChevronRight } from "lucide-react";
import { PaymentArt, examples } from "./PaymentArt";
import "./tour.css";
import "./journey.css";

const steps = [
  ["Set up your gateway", "Choose your settlement wallet and add Railor Pay to your site with the SDK or a payment link."],
  ["Customers pay", "They open checkout, scan a QR code or connect a wallet, then approve the payment."],
  ["Get paid in your wallet", "Receive USDC on Arc, Base or Solana, or EURC on Arc. Timing depends on the network."]
];

function PaymentScenes() {
  return <div className="flow-pair">
    <div className="flow-film flow-wait" role="img" aria-label="A customer has paid, but their Pro upgrade is still waiting for manual review.">
      <div className="flow-window">
        <div><LockKeyhole/> Pro plan <small>#1048</small></div>
        <strong><Clock3/> Awaiting review</strong>
      </div>
      <span className="flow-message"><MessageCircle/> I paid. Can you check?</span>
      <span className="flow-hash"><Wallet/> 0x7a1…e42b</span>
      <span className="flow-search"><ScanLine/> Checking transfer</span>
    </div>
    <div className="flow-film flow-done" role="img" aria-label="Railor Pay verifies the payment and the merchant app automatically unlocks Pro.">
      <div className="flow-route">
        <img src="/brand/usdc.svg" alt=""/>
        <i/><img src="/brand/railor-pay-mark.svg" alt=""/><i/><LockKeyholeOpen/>
      </div>
      <div className="flow-window">
        <div><img src="/brand/railor-pay-mark.svg" alt=""/> Railor Pay <small>#1048</small></div>
        <strong><Check/> Payment confirmed</strong>
      </div>
      <span className="flow-unlock"><LockKeyholeOpen/> Pro unlocked</span>
    </div>
  </div>;
}

function Diagram({ step }: { step: number }) {
  return <div className="gateway-art" aria-hidden="true">
    {step === 0 ? <>
      <div><Settings2/> Gateway settings</div>
      <strong><Wallet/> Settlement wallet <Check/></strong>
      <span><img src="/brand/arc-icon.png" alt=""/> Arc <img src="/brand/usdc.svg" alt=""/> USDC</span>
    </> : step === 1 ? <>
      <div><img src="/brand/railor-pay-mark.svg" alt=""/> Pro plan</div>
      <strong>100.00 USDC</strong>
      <span><Wallet/> Pay with wallet <ChevronRight/></span>
    </> : <>
      <div><Check/> Settled on Arc</div>
      <strong>+99.50 USDC</strong>
      <span>Platform fee <b>0.50 USDC</b></span>
    </>}
  </div>;
}

export function HowItWorks() {
  const [paused, setPaused] = useState(false);
  return <section className="journey" data-paused={paused}>
    <div className="pay-width">
      <PaymentScenes/>
      <div id="videos" className="journey-title">
        <h2>How Railor Pay works</h2>
        <button type="button" aria-label={paused?"Play walkthrough":"Pause walkthrough"} onClick={()=>setPaused(!paused)}>{paused?<Play size={17}/>:<Pause size={17}/>}</button>
      </div>
      <div className="journey-grid">{steps.map(([title,copy],i)=>
        <article key={title}><p>0{i+1}</p><h3>{title}</h3><span>{copy}</span><Diagram step={i}/></article>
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
