import { useState, type CSSProperties } from "react";
import { ArrowRight, Check, LockKeyhole } from "lucide-react";
import { TokenLogo } from "@/components/TokenLogo";

const brands = [
  { name: "Forma Studio", item: "Brand identity", amount: "120.00", currency: "EURC", color: "#0b4c95", on: "#fff", tint: "#eaf3fb" },
  { name: "Corner Cafe", item: "Table 4", amount: "38.50", currency: "USDC", color: "#b5471f", on: "#fff", tint: "#fdf0e4" },
  { name: "Acme Cloud", item: "Team plan", amount: "290.00", currency: "USDC", color: "#c8f04b", on: "#0a0d14", tint: "#f7fce6" },
  { name: "Paper Weekly", item: "Annual access", amount: "64.00", currency: "EURC", color: "#0a7547", on: "#fff", tint: "#e6f7ef" },
];

/** Click a brand and the same checkout takes its name and color. All four are examples. */
export function WhiteLabel() {
  const [index, setIndex] = useState(0);
  const brand = brands[index];
  return <section className="band" id="white-label"><div className="wrap label">
    <div className="label-text">
      <h2 data-reveal-lines><span>Your brand,</span><span>through to the receipt.</span></h2>
      <p>Use your business name, logo, button color and support email on hosted checkout. Preview the page in Settings before sharing a payment link.</p>
      <a className="btn" href="/dashboard/settings#checkout-brand">Customize checkout <ArrowRight size={17}/></a>
    </div>
    <div className="label-stage" style={{ "--brand": brand.color, "--on": brand.on, "--tint": brand.tint } as CSSProperties}>
      <div className="label-picks" role="group" aria-label="Example brands">{brands.map((item, i) =>
        <button key={item.name} type="button" aria-pressed={i === index} onClick={() => setIndex(i)} style={{ "--c": item.color } as CSSProperties}><i/>{item.name}</button>)}</div>
      <div className="label-pair" key={brand.name}>
        <div className="label-card"><header><i>{brand.name[0]}</i><b>{brand.name}</b><LockKeyhole size={14}/></header>
          <span>{brand.item}</span><strong className="num">{brand.amount} <small><TokenLogo currency={brand.currency} size={20}/>{brand.currency}</small></strong>
          <em>Pay {brand.amount} {brand.currency}</em></div>
        <div className="label-card label-receipt"><header><i>{brand.name[0]}</i><b>{brand.name}</b></header>
          <span><Check size={16}/>Payment received</span><strong className="num">{brand.amount} <small>{brand.currency}</small></strong><hr/><small>Receipt for {brand.item}</small></div>
      </div>
      <small>Example checkouts</small>
    </div>
  </div></section>;
}
