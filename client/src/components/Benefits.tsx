import { Link } from "wouter";
import { ArrowUpRight } from "lucide-react";

export function Benefits() {
  return <section className="pay-width rp-stories" id="why">
    <div>
      <p className="pay-label">Why Railor Pay</p>
      <h2>One checkout, your brand.</h2>
    </div>
    <div id="benefits" className="pay-reasons">
      <article><strong>0.5% per payment</strong><p>See your proceeds before you charge. The same platform rate applies to links, invoices and API checkouts.</p></article>
      <article><strong>Settle to your wallet</strong><p>Receive USDC or EURC on Arc. Customers can also move USDC from Solana, Base or Ethereum through Circle CCTP before they pay.</p>
      <div>{["arc-icon.png","usdc.svg","eurc.svg","chains/base.svg","chains/solana.svg","chains/ethereum.svg","circle.svg"].map((logo,i)=><img key={logo} src={"/brand/"+logo} alt={["Arc","USDC","EURC","Base","Solana","Ethereum","Circle"][i]}/>)}</div></article>
      <article><strong>Keep your identity</strong><p>Use your name, logo and accent color from checkout through the web receipt. Start with a payment link and add an API when you need it.</p></article>
    </div>
    <div className="rp-photos">
      <Link href="/dashboard/invoices">
        <img src="/brand/freelancer.jpg" width="1000" height="667" alt="" loading="lazy"/>
        <span>For freelancers</span>
        <strong>Invoice a client <ArrowUpRight/></strong>
      </Link>
      <Link href="/dashboard/payment-links">
        <img src="/brand/business.jpg" width="1000" height="667" alt="" loading="lazy"/>
        <span>For teams</span>
        <strong>Share a checkout <ArrowUpRight/></strong>
      </Link>
    </div>
  </section>
}