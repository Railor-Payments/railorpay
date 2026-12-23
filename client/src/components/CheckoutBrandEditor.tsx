import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { defaultBrand, type CheckoutBrand } from "@shared/checkoutBrand";
import { Pane } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { BrandColors, BrandPreview } from "./BrandPreview";

const endpoint="/api/merchant/checkout-brand";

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
          <BrandColors value={brand.color} onChange={color=>update({color})}/>
          <label className="grid gap-2 text-[.9375rem] font-medium">Support email for your customers
            <Input type="email" name="supportEmail" autoComplete="email" spellCheck={false} placeholder="help@yourshop.com" required={brand.enabled} value={brand.email} onChange={e=>update({email:e.target.value})}/></label>
          <div><Button type="submit" disabled={brand.enabled&&!name}>{save.isPending?"Saving…":"Save design"}</Button></div>
        </fieldset>
        <p className={saved.isError||save.isError?"wrong":"hint"} role="status">{note}</p>
      </form>
      <BrandPreview look={look} color={brand.color} logo={logo} name={name} email={brand.email}>{look&&!brand.enabled?"Only you see this. Turn on “Use my brand” and save to show it to customers.":undefined}</BrandPreview>
    </div>
  </Pane>;
}
