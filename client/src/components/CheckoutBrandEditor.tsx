import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { brandForeground, defaultBrand, type CheckoutBrand } from "@shared/checkoutBrand";
import { Pane } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { TokenLogo } from "./TokenLogo";

const endpoint="/api/merchant/checkout-brand";
const swatches=["#0a0d14","#1f4fd8","#0f766e","#15803d","#b5471f","#b91c1c","#a21caf","#6d28d9","#92600a","#475569"];
/** The standard pay button, for shops without their own brand. */
const plain="#0a0d14";

export function CheckoutBrandEditor({name,logo}:{name?:string;logo?:string|null}) {
  const saved=useQuery<CheckoutBrand>({queryKey:[endpoint]});
  const [draft,setDraft]=useState<CheckoutBrand>();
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
  };
  const active=brand.enabled && name;
  const color=active?brand.color:plain;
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
      <figure className="brand-view" aria-label="Checkout preview">
        <div className="brand-side"><img src="/brand/scene/signal-off.webp" alt=""/>
          <div>{active?<>{logo&&<img src={logo} width="28" height="28" alt=""/>}<b>{name}</b></>:<img src="/brand/railor-pay-light.svg" width="96" height="24" alt="Railor Pay"/>}</div>
          <p>100.00 <small>USDC</small></p>
        </div>
        <div className="brand-pay">
          <span><TokenLogo currency="USDC" size={18}/>USDC on Arc</span><i/><i/>
          <strong style={{backgroundColor:color,color:brandForeground(color)}}>Pay 100.00 USDC</strong>
          <small>{active&&brand.email?brand.email:"support@railor.xyz"}</small>
        </div>
      </figure>
    </div>
  </Pane>;
}
