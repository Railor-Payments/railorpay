import { brandForeground } from "@shared/checkoutBrand";
import type { ReactNode } from "react";
import { Link } from "wouter";
import { LockKeyhole } from "lucide-react";
import "@/pay-site.css";
import "@/pages/checkout.css";

export function CheckoutFrame({ children,brand }: { children: ReactNode;brand?:{name:string;logo?:string|null;color:string} }) {
  return <div className="checkout-shell" style={brand?{"--brand-button":brand.color,"--brand-text":brandForeground(brand.color)} as React.CSSProperties:undefined}>
    <header className="checkout-top">{brand ? <strong className="flex items-center gap-3 min-w-0 break-words">{brand.logo && <img src={brand.logo} width="36" height="36" className="h-9 w-9 rounded-lg object-contain" alt="" onError={e=>{e.currentTarget.hidden=true}}/>}<b className="truncate">{brand.name}</b></strong> : <Link href="/" aria-label="Railor Pay home"><img src="/brand/railor-pay.svg" alt="Railor Pay" width="139" height="34" /></Link>}
      <span className="checkout-secure"><LockKeyhole size={13} /> Secured by Railor Pay</span></header>
    {children}
  </div>;
}
