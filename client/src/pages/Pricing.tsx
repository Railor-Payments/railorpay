import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { Link } from "wouter";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { FeeComparison } from "@/components/FeeComparison";
import { TokenLogo } from "@/components/TokenLogo";
import { checkoutAmounts, PLATFORM_FEE_BPS } from "@shared/checkoutFee";
import "./pricing.css";

const rate = PLATFORM_FEE_BPS/100+"%";
const format = new Intl.NumberFormat("en-US",{ minimumFractionDigits:2, maximumFractionDigits:6 });

export default function Pricing() {
  const [currency,setCurrency]=useState("USDC");
  const [amount,setAmount]=useState("100.00");
  const valid=/^\d{1,9}(?:\.\d{0,6})?$/.test(amount)&& Number(amount)>0;
  const result=valid?checkoutAmounts(amount.replace(/\.$/,"")):null;
  return <div className="pay-site">
    <Navbar/>
    <main className="pay-width">
      <section className="pricing-intro">
        <div>
          <p className="pay-label">Railor Pay pricing</p>
          <h1>{rate} per<br/>payment.</h1>
          <p>Calculate your proceeds in USDC or EURC. Network fees and any costs to bridge funds are separate.</p>
          <Link href="/login" className="pay-primary">Get started <ArrowUpRight size={18}/></Link>
        </div>
        <div className="estimate">
          <label htmlFor="gross">Payment amount</label>
          <div className="estimate-input">
            <input id="gross" inputMode="decimal" value={amount} maxLength={16} onChange={e=>setAmount(e.target.value.replace(",","."))} aria-invalid={!valid}/>
            <TokenLogo currency={currency} size={24}/>
            <select aria-label="Payment currency" value={currency} onChange={e=>setCurrency(e.target.value)}><option>USDC</option><option>EURC</option></select>
          </div>
          {!valid&&<p role="alert">Enter a positive amount with up to 9 digits and 6 decimal places.</p>}
          <dl aria-live="polite">
            <div><dt>Platform fee · {rate}</dt><dd>{result?format.format(+result.fee)+" "+currency:"—"}</dd></div>
            <div><dt>You receive</dt><dd>{result?format.format(+result.net)+" "+currency:"—"}</dd></div>
          </dl>
          <a href="#fees">Compare processing fees ↓</a>
        </div>
      </section>
      <FeeComparison/>
      <div className="pay-account-link">Manage optional merchant tools in your <Link href="/dashboard/premium">workspace plan settings</Link>.</div>
    </main>
    <Footer/>
  </div>;
}
