import type { CSSProperties, ReactNode } from "react";
import { brandForeground } from "@shared/checkoutBrand";
import { TokenLogo } from "./TokenLogo";
import { Track } from "./rail/Track";

const swatches=["#0a0d14","#1f4fd8","#0f766e","#15803d","#b5471f","#b91c1c","#a21caf","#6d28d9","#92600a","#475569"];

export function BrandColors({value,onChange,label="Button color"}:{value:string;onChange:(color:string)=>void;label?:string}) {
  return <div className="grid gap-2.5" role="group" aria-label={label}>
    <span className="text-[.9375rem] font-medium">{label}</span>
    <div className="brand-colors">{swatches.map(color=><button type="button" key={color} aria-label={color} aria-pressed={value.toLowerCase()===color} style={{backgroundColor:color}} onClick={()=>onChange(color)}/>)}
      <label title="Pick any color"><input type="color" aria-label="Pick any color" value={value} onChange={e=>onChange(e.target.value)}/><code>{value}</code></label></div>
  </div>;
}

/** A small, still copy of the checkout page. `look` puts the merchant's brand on it. */
export function BrandPreview({look,color,logo,name,email,children}:{look:boolean;color:string;logo?:string|null;name?:string;email?:string;children?:ReactNode}) {
  return <figure className="brand-view" aria-label="Checkout preview" style={look?{"--brand":color,"--on-brand":brandForeground(color)} as CSSProperties:undefined}>
    <div className="brand-side" data-brand={look}>
      {look?<Track count={26} wide/>:<img src="/brand/scene/signal-off.webp" alt=""/>}
      <div>{look?<>{logo&&<img src={logo} width="28" height="28" alt=""/>}<b>{name||"Your business"}</b></>:<img src="/brand/railor-pay-light.svg" width="96" height="24" alt="Railor Pay"/>}</div>
      <p>100.00 <small>USDC</small></p>
    </div>
    <div className="brand-pay">
      <span><TokenLogo currency="USDC" size={18}/>USDC on Arc</span>
      <div><em>Scan QR</em><em data-on="true">Pay with wallet</em></div>
      <strong>Pay 100.00 USDC</strong>
      <small>Get payment help<b>{(look&&email?.trim())||"support@railor.xyz"}</b></small>
    </div>
    {children&&<figcaption>{children}</figcaption>}
  </figure>;
}
