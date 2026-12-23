import { useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { FeeComparison } from "@/components/FeeComparison";
import { useReveal } from "@/components/rail/motion";
import { checkoutAmounts, PLATFORM_FEE_BPS } from "@shared/checkoutFee";
import "@/styles/site.css";
import "@/styles/landing.css";
import "@/styles/pages.css";

const rate = PLATFORM_FEE_BPS/100+"%";
const format = new Intl.NumberFormat("en-US",{ minimumFractionDigits:2, maximumFractionDigits:6 });

export default function Pricing() {
  const page=useRef<HTMLDivElement>(null);
  useReveal(page);
  const [currency,setCurrency]=useState("USDC");
  const [amount,setAmount]=useState("100.00");
  const valid=/^\d{1,9}(?:\.\d{0,6})?$/.test(amount)&& Number(amount)>0;
  const result=valid?checkoutAmounts(amount.replace(/\.$/,"")):null;
  return <div className="site" ref={page}>
    <a href="#content" className="sr-only focus:not-sr-only skip">Skip to content</a>
    <Navbar/>
    <main id="content" className="page">
      <section className="band"><div className="wrap rate">
        <div className="rate-text">
          <h1><span>{rate} per</span><span>payment.</span></h1>
          <p>Calculate your proceeds in USDC or EURC. Network fees and any costs to bridge funds are separate.</p>
          <a href="/login" className="btn">Get started <ArrowRight size={18}/></a>
        </div>
        <figure className="cut">
          <img className="cut-rest" src="/brand/scene/coin.webp" width="760" height="776" alt=""/>
          <img className="cut-fee" src="/brand/scene/coin.webp" width="760" height="776" alt=""/>
          <figcaption><b className="num">{rate}</b> drawn to scale</figcaption>
        </figure>
        <div className="sum">
          <div>
            <label htmlFor="gross">Payment amount</label>
            <div className="sum-in">
              <input id="gross" inputMode="decimal" value={amount} maxLength={16} onChange={e=>setAmount(e.target.value.replace(",","."))} aria-invalid={!valid}/>
              <div className="segs" role="group" aria-label="Payment currency">{["USDC","EURC"].map(item=>
                <button key={item} type="button" aria-pressed={currency===item} onClick={()=>setCurrency(item)}>{item}</button>)}</div>
            </div>
          </div>
          <div aria-live="polite"><span>Platform fee · {rate}</span><strong>{result?format.format(+result.fee):"—"} <small>{currency}</small></strong></div>
          <div className="sum-net" aria-live="polite"><span>You receive</span><strong>{result?format.format(+result.net):"—"} <small>{currency}</small></strong></div>
          {!valid&&<p role="alert">Enter a positive amount with up to 9 digits and 6 decimal places.</p>}
        </div>
      </div></section>
      <FeeComparison/>
      <div className="wrap rate-plans">Manage optional merchant tools in your <a className="text-link" href="/dashboard/premium">workspace plan settings</a>.</div>
    </main>
    <Footer/>
  </div>;
}
