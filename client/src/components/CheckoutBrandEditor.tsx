import { useState, type CSSProperties } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { brandForeground, defaultBrand, type CheckoutBrand } from "@shared/checkoutBrand";
import { Pane } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { TokenLogo } from "./TokenLogo";
import { Track } from "./rail/Track";

const endpoint="/api/merchant/checkout-brand";
const swatches=["#0a0d14","#1f4fd8","#0f766e","#15803d","#b5471f","#b91c1c","#a21caf","#6d28d9","#92600a","#475569"];

export function CheckoutBrandEditor({name,logo}:{name?:string;logo?:string|null}) {
  const saved=useQuery<CheckoutBrand>({queryKey:[endpoint]});
  const [draft,setDraft]=useState<CheckoutBrand>();
  // Trying a colour or an email shows it at once, even before the brand is switched on.
  const [trying,setTrying]=useState(false);
  const brand=draft ?? saved.data ?? defaultBrand;
  const save=useMutation({
    mutationFn: async (value:CheckoutBrand) => {
      const response=await apiRequest("POST",endpoint,value);
      return await response.json() as CheckoutBrand;
    },
    onSuccess(value){
      queryClient.setQueryData([endpoint],value);
      setDraft(undefined);
    }
  });
  const update=(changes:Partial<CheckoutBrand>)=>{
    save.reset();
    setDraft({...brand,...changes});
    setTrying(changes.enabled===undefined);
  };
  const look=brand.enabled||trying;
  const note=saved.isError?"Couldn’t load checkout branding.":brand.enabled&&!name?"Save your business name first.":save.isSuccess?"Checkout branding saved.":save.isError?"Couldn’t save branding. Check your support email and retry.":"";
  return <Pane id="checkout-brand" title="Checkout design" note="Puts your name and logo on payment pages and web receipts. The address stays on Railor Pay.">
    <div className="brand-edit">
      <form onSubmit={e=>{e.preventDefault();save.mutate(brand)}}>
        <fieldset className="form" disabled={saved.isLoading||saved.isError||save.isPending}>
          <label className="switch-line"><span><b>Use my brand</b><small>On checkout and receipts</small></span><Switch checked={brand.enabled} onCheckedChange={enabled=>update({enabled})}/></label>
          <div className="grid gap-2.5" role="group" aria-label="Button color">
            <span className="text-[.9375rem] font-medium">Button color</span>
            <div className="brand-colors">{swatches.map(value=><button type="button" key={value} aria-label={value} aria-pressed={brand.color.toLowerCase()===value} style={{backgroundColor:value}} onClick={()=>update({color:value})}/>)}
              <label title="Pick any color"><input type="color" aria-label="Pick any color" value={brand.color} onChange={e=>update({color:e.target.value})}/><code>{brand.color}</code></label></div>
          </div>
          <label className="grid gap-2 text-[.9375rem] font-medium">Support email for your customers
            <Input type="email" name="supportEmail" autoComplete="email" spellCheck={false} placeholder="help@yourshop.com" required={brand.enabled} value={brand.email} onChange={e=>update({email:e.target.value})}/></label>
          <div><Button type="submit" disabled={brand.enabled&&!name}>{save.isPending?"Saving…":"Save design"}</Button></div>
        </fieldset>
        <p className={saved.isError||save.isError?"wrong":"hint"} role="status">{note}</p>
      </form>
      <figure className="brand-view" aria-label="Checkout preview" style={look?{"--brand":brand.color,"--on-brand":brandForeground(brand.color)} as CSSProperties:undefined}>
        <div className="brand-side" data-brand={look}>
          {look?<Track count={26} wide/>:<img src="/brand/scene/signal-off.webp" alt=""/>}
          <div>{look?<>{logo&&<img src={logo} width="28" height="28" alt=""/>}<b>{name||"Your business"}</b></>:<img src="/brand/railor-pay-light.svg" width="96" height="24" alt="Railor Pay"/>}</div>
          <p>100.00 <small>USDC</small></p>
        </div>
        <div className="brand-pay">
          <span><TokenLogo currency="USDC" size={18}/>USDC on Arc</span>
          <div><em>Scan QR</em><em data-on="true">Pay with wallet</em></div>
          <strong>Pay 100.00 USDC</strong>
          <small>Get payment help<b>{(look&&brand.email.trim())||"support@railor.xyz"}</b></small>
        </div>
        {look&&!brand.enabled&&<figcaption>Only you see this. Turn on “Use my brand” and save to show it to customers.</figcaption>}
      </figure>
    </div>
  </Pane>;
}
