import { QRCodeSVG } from "qrcode.react";
import { Check, CircleCheck, FileText, Link2, LockKeyhole, Send, Terminal, Webhook } from "lucide-react";
import "./payment-art.css";

export const examples = [
  { kind:"checkout", title:"Branded checkout", copy:"Give customers a payment page with your logo, colors and order details.", href:"#white-label", doc:"introduction", prompt:"Build a branded Railor Pay hosted checkout. Create the payment on the server and redirect to the returned checkout URL." },
  { kind:"qr", title:"Scan to pay", copy:"Display a QR code at the counter. One scan opens the checkout on a phone.", href:"/dashboard/qr-codes", doc:"one-time-payments", prompt:"Show me how to display a payment QR code for a hosted checkout and verify its status on the server." },
  { kind:"invoice", title:"Client invoices", copy:"Itemize your work, send an invoice by email and track what’s been paid.", href:"/dashboard/invoices", doc:"transactions", prompt:"Help me match client invoices to Railor Pay transactions with an order reference and a verified payment status." },
  { kind:"link", title:"Payment links", copy:"Share a checkout by email, text or WhatsApp, even without a website.", href:"/dashboard/payment-links", doc:"create-payment", prompt:"Create a shareable USDC payment link with Railor Pay using a server-side API key. Show how to test it safely." },
  { kind:"api", title:"Checkout API", copy:"Create payments from your server with the JavaScript or Python SDK.", href:"#integration", doc:"payments", prompt:"Write a server-side Railor Pay checkout using the SDK, environment variables and idempotency. Include a test payment." },
  { kind:"events", title:"Signed webhooks", copy:"Update orders automatically when payments are confirmed.", href:"/docs#webhooks", doc:"webhooks", prompt:"Implement a Railor Pay webhook handler with signature verification, duplicate handling and server-side payment verification." }
] as const;

export function PaymentArt({kind}:{kind:typeof examples[number]["kind"]}) {
  return <div aria-hidden="true" className="pay-art">
    {kind==="checkout" && <>
      <div className="art-phone"><div><b>Forma Studio</b><LockKeyhole/></div>
        <small>Design deposit</small><strong>250.00</strong>
        <div><img src="/brand/usdc.svg" alt=""/>USDC <Check/></div>
        <div><img src="/brand/eurc.svg" alt=""/>EURC</div><em>Continue to wallet</em>
      </div><div className="art-float"><CircleCheck/> Payment received<b>+248.75 USDC</b></div>
    </>}
    {kind==="qr" && <div className="art-qr"><QRCodeSVG value="https://pay.railor.xyz/#transfers" size={156} marginSize={1} fgColor="#201321"/><b>Scan to try checkout</b></div>}
    {kind==="invoice" && <div className="art-bill">
      <div><FileText/> Invoice #1048 <em>Paid</em></div>
      <small>Forma Studio</small><div>Design <b>180.00</b></div><div>Illustration <b>70.00</b></div>
      <div>Total <b>250 USDC</b></div>
    </div>}
    {kind==="link" && <>
      <div className="art-chat"><b>Forma Studio</b><span>Your order is ready!<br/><u>pay.railor.xyz/…</u></span><span>Paid, thank you! <Check/></span><Send/></div>
      <div className="art-float"><Link2/> Checkout link<b>Copied to clipboard</b></div>
    </>}
    {kind==="api" && <div className="art-code"><div><Terminal/> server.ts <i>● ● ●</i></div>
      <code><i>import</i> "railorpay"<br/><br/><i>POST</i> /api/payments/create<br/><br/><b>200 OK</b> · Checkout created</code>
    </div>}
    {kind==="events" && <div className="art-events">{["Payment confirmed","Signature verified","Order updated"].map((label,i)=>
      <div key={label}>{i===0?<Webhook/>:<CircleCheck/>}{label}<b>0{i+1}</b></div>)}</div>}
  </div>;
}
