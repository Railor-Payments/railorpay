import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { brandForeground, defaultBrand, type CheckoutBrand } from "@shared/checkoutBrand";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TokenLogo } from "./TokenLogo";

const endpoint="/api/merchant/checkout-brand";
export function CheckoutBrandEditor({name,logo}:{name?:string;logo?:string|null}) {
  useEffect(()=>{
    if(window.location.hash==="#checkout-brand") document.getElementById("checkout-brand")?.scrollIntoView();
  },[]);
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
  const color=active?brand.color:defaultBrand.color;
  return <Card id="checkout-brand">
    <CardHeader><CardTitle>White-label checkout</CardTitle>
      <p className="text-sm text-muted-foreground">Use your saved business name and logo on payment links and web receipts. Checkout stays on the Railor Pay domain.</p>
    </CardHeader>
    <CardContent className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={e=>{e.preventDefault();save.mutate(brand)}}>
        <fieldset className="grid gap-4 text-sm" disabled={saved.isLoading||saved.isError||save.isPending}>
          <label className="flex items-center gap-2"><input type="checkbox" checked={brand.enabled} onChange={e=>update({enabled:e.target.checked})}/>Use my brand on checkout and receipts</label>
          <label className="flex items-center gap-3">Button color<input type="color" className="h-10 w-14" value={brand.color} onChange={e=>update({color:e.target.value})}/>{brand.color}</label>
          <label className="grid gap-2">Customer support email
            <input className="rounded-lg border p-3" type="email" name="supportEmail" autoComplete="email" spellCheck={false} required={brand.enabled} value={brand.email} onChange={e=>update({email:e.target.value})}/>
          </label>
          <button className="pay-primary disabled:opacity-50" disabled={brand.enabled&&!name}>{save.isPending?"Saving…":"Save checkout branding"}</button>
        </fieldset>
        <p className="mt-2 text-sm" role="status">{saved.isError?"Couldn’t load checkout branding.":brand.enabled&&!name?"Save your business name above first.":save.isSuccess?"Checkout branding saved.":save.isError?"Couldn’t save branding. Check your support email and retry.":""}</p>
      </form>
      <div className="grid content-center gap-5 rounded-2xl border bg-stone-50 p-6 text-sm">
        <small>Checkout preview</small>
        {active?<strong className="flex items-center gap-3 break-all">{logo&&<img src={logo} width="36" height="36" className="rounded-lg object-contain" alt=""/>}{name}</strong>:<img src="/brand/railor-pay.svg" width="130" height="32" alt="Railor Pay"/>}
        <strong className="text-2xl"><TokenLogo currency="USDC" size={26}/> 100.00 USDC</strong>
        <div className="rounded-xl border p-3 text-center font-semibold" style={{backgroundColor:color,color:brandForeground(color)}}>Pay 100.00 USDC</div>
        <small className="break-all">{active?brand.email:"support@railor.xyz"}</small>
      </div>
    </CardContent>
  </Card>
}