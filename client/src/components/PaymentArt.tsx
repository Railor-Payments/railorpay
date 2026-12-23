import { QRCodeSVG } from "qrcode.react";
import { ArrowRight, Check, Link2, LockKeyhole, LockKeyholeOpen, Mail } from "lucide-react";
import { TokenLogo } from "@/components/TokenLogo";
import { Track } from "@/components/rail/Track";
import "@/styles/art.css";

export const examples = [
  { kind:"checkout", title:"Branded checkout", copy:"Give customers a payment page with your logo, colors and order details.", href:"#white-label", doc:"introduction", prompt:"Build a branded Railor Pay hosted checkout. Create the payment on the server and redirect to the returned checkout URL." },
  { kind:"qr", title:"Scan to pay", copy:"Display a QR code at the counter. One scan opens the checkout on a phone.", href:"/dashboard/qr-codes", doc:"one-time-payments", prompt:"Show me how to display a payment QR code for a hosted checkout and verify its status on the server." },
  { kind:"invoice", title:"Client invoices", copy:"Itemize your work, send an invoice by email and track what’s been paid.", href:"/dashboard/invoices", doc:"transactions", prompt:"Help me match client invoices to Railor Pay transactions with an order reference and a verified payment status." },
  { kind:"link", title:"Payment links", copy:"Share a checkout by email, text or WhatsApp, even without a website.", href:"/dashboard/payment-links", doc:"create-payment", prompt:"Create a shareable USDC payment link with Railor Pay using a server-side API key. Show how to test it safely." },
  { kind:"api", title:"Checkout API", copy:"Create payments from your server with the JavaScript or Python SDK.", href:"#integration", doc:"payments", prompt:"Write a server-side Railor Pay checkout using the SDK, environment variables and idempotency. Include a test payment." },
  { kind:"events", title:"Signed webhooks", copy:"Update orders automatically when payments are confirmed.", href:"/docs#webhooks", doc:"webhooks", prompt:"Implement a Railor Pay webhook handler with signature verification, duplicate handling and server-side payment verification." }
] as const;

/** Small working drawings of each product. They move on hover and when their tile is reached. */
export function PaymentArt({kind}:{kind:typeof examples[number]["kind"]}) {
  return <div aria-hidden="true" className={"art art-"+kind}>
    {kind==="checkout" && <>
      <div className="art-page"><header><b>Forma Studio</b><LockKeyhole size={13}/></header>
        <span>Design deposit</span><strong className="num">250.00 <small>USDC</small></strong>
        <div className="art-tokens"><i data-on="true"><TokenLogo currency="USDC" size={18}/>USDC</i><i><TokenLogo currency="EURC" size={18}/>EURC</i></div>
        <em>Pay 250.00 USDC</em>
      </div>
      <div className="art-swatches"><i/><i/><i/><i/></div>
    </>}
    {kind==="qr" && <div className="art-code-card"><QRCodeSVG value="https://pay.railor.xyz/#transfers" size={150} fgColor="#0a0d14" bgColor="transparent"/><i/></div>}
    {kind==="invoice" && <div className="art-sheet">
      <header><b>Invoice 1048</b><span className="lamp" data-tone="ok">Paid</span></header>
      <p>Design <b className="num">180.00</b></p><p>Illustration <b className="num">70.00</b></p>
      <p className="art-sum">Total <b className="num">250.00 USDC</b></p><i className="art-stamp"><Check size={30} strokeWidth={2.2}/></i>
    </div>}
    {kind==="link" && <div className="art-talk">
      <p>Your order is ready.</p>
      <p className="art-url"><Link2 size={16}/>pay.railor.xyz/pay/…</p>
      <p className="art-me">Paid, thank you <Check size={15}/></p>
    </div>}
    {kind==="api" && <pre className="art-term"><code><b>POST</b> /api/payments/create{"\n"}{"{"}{"\n"}  "amount": <u>"100.00"</u>,{"\n"}  "currency": <u>"USDC"</u>{"\n"}{"}"}</code><code><span className="lamp" data-tone="ok">200</span> Checkout created</code></pre>}
    {kind==="events" && <div className="art-story">
      <div className="art-before"><small>Checking by hand</small>
        <p><Mail size={15}/>I paid. Can you check?</p><p className="mono">0x7a1…e42b</p>
        <span className="lamp" data-tone="wait" data-live="true">Awaiting review</span></div>
      <div className="art-after"><small>With a webhook</small>
        <Track count={28} wide state="ok"/>
        <p><Check size={15}/>Payment confirmed</p><p><Check size={15}/>Signature verified</p>
        <span className="art-unlock"><LockKeyhole size={17}/><LockKeyholeOpen size={17}/>Pro unlocked <ArrowRight size={14}/></span></div>
    </div>}
  </div>;
}
