import type { CSSProperties, ReactNode } from "react";
import { Link } from "wouter";
import { BadgeCheck, LockKeyhole } from "lucide-react";
import { brandForeground } from "@shared/checkoutBrand";
import { Track } from "@/components/rail/Track";
import "@/styles/till.css";

export type TillBrand = { name: string; logo?: string | null; color: string };

/**
 * Every hosted payment screen: the order beside the payment. Railor Pay pages show a railway
 * signal that turns green once the payment is confirmed. Merchant pages use the merchant's colour.
 */
export function CheckoutFrame({ children, order, brand, state = "wait" }: {
  children: ReactNode; order?: ReactNode; brand?: TillBrand; state?: "wait" | "paid";
}) {
  const style = brand ? { "--brand-button": brand.color, "--brand-text": brandForeground(brand.color) } as CSSProperties : undefined;
  return <main className="till" data-brand={!!brand} data-state={state} data-order={!!order} style={style}>
    <div className="till-side">
      {brand ? <Track count={64} wide filled={state === "paid" ? 64 : 0} className="till-ties"/>
        : <div className="till-art" aria-hidden="true">
          <img src="/brand/scene/signal-off.webp" width="1280" height="1280" alt=""/>
          <img src="/brand/scene/signal.webp" width="1280" height="1280" alt="" className="till-art-on"/>
        </div>}
      <div className="till-top">
        {brand ? <strong className="till-name">{brand.logo && <img src={brand.logo} width="40" height="40" alt="" onError={event => { event.currentTarget.hidden = true; }}/>}<b>{brand.name}</b></strong>
          : <Link href="/" aria-label="Railor Pay home"><img src="/brand/railor-pay-light.svg" alt="Railor Pay" width="145" height="38"/></Link>}
        {brand && <span className="till-secure"><LockKeyhole size={14} aria-hidden/> Secured by Railor Pay</span>}
      </div>
      {order}
    </div>
    <div className="till-pay"><div className="till-body">{children}</div></div>
  </main>;
}

/** The merchant's mark and name above an amount. */
export function Payee({ name, logo, verified }: { name: string; logo?: string | null; verified?: boolean }) {
  return <p className="till-payee">
    {logo ? <img alt="" src={logo} width="44" height="44" onError={event => { event.currentTarget.hidden = true; }}/> : <i aria-hidden="true">{name.charAt(0).toUpperCase()}</i>}
    <span>{name}</span>
    {verified && <span title="Verified merchant"><BadgeCheck size={18} aria-label="Verified merchant"/></span>}
  </p>;
}
