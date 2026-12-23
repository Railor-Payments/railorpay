import { forwardRef, useId, useState, type ComponentProps } from "react";
import { useFormContext } from "react-hook-form";
import { ImagePlus, Plus, X } from "lucide-react";
import { TokenLogo } from "@/components/TokenLogo";
import { Button } from "@/components/ui/button";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";

/** The one figure a payment form is about, typed at reading size. */
export const AmountInput = forwardRef<HTMLInputElement, ComponentProps<"input"> & { currency?: string }>(({ currency, className = "", ...props }, ref) =>
  <div className={"sum-input " + className}>
    <input ref={ref} type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00" {...props}/>
    {currency && <span><TokenLogo currency={currency} size={22}/>{currency}</span>}
  </div>);
AmountInput.displayName = "AmountInput";

/** Sends a picture to the shop's image store and returns its address. */
async function upload(file: File): Promise<string> {
  const body = new FormData();
  body.append("image", file);
  const response = await fetch("/api/payments/product-image", { method: "POST", body, credentials: "include" });
  if (!response.ok) throw new Error("Failed to upload image");
  return (await response.json()).url;
}

type Picture = { url?: string; uploadedUrl?: string };

/** One picture: choose a file, or paste where it already lives. */
export function ImagePick({ label, value, onChange, error }: { label: string; value?: Picture; onChange: (value: Picture) => void; error?: string }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [broken, setBroken] = useState("");
  const shown = value?.uploadedUrl || value?.url;

  async function pick(file?: File) {
    if (!file) return;
    setBusy(true); setProblem("");
    try { onChange({ uploadedUrl: await upload(file), url: "" }); }
    catch (cause) { setProblem(cause instanceof Error ? cause.message : "Failed to upload image"); }
    finally { setBusy(false); }
  }

  return <div className="image-pick">
    <input id={id} type="file" accept="image/*" className="sr-only" disabled={busy} onChange={event => { void pick(event.target.files?.[0]); event.target.value = ""; }}/>
    <label htmlFor={id} data-busy={busy} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void pick(event.dataTransfer.files?.[0]); }}>
      {shown && shown !== broken ? <img src={shown} alt="" onError={() => setBroken(shown)}/> : <ImagePlus aria-hidden="true"/>}
      <span className="sr-only">{busy ? "Uploading" : `Upload ${label.toLowerCase()}`}</span>
    </label>
    <div>
      <b>{busy ? "Uploading…" : label}</b>
      <Input type="url" aria-label={`${label} address`} placeholder="Or paste an image URL" value={value?.url || ""} onChange={event => onChange({ ...value, url: event.target.value })}/>
      {(problem || error) && <p role="alert" className="wrong">{problem || error}</p>}
    </div>
    {shown && <button type="button" className="desk-icon" aria-label={`Remove ${label.toLowerCase()}`} onClick={() => onChange({})}><X/></button>}
  </div>;
}

type Product = { name: string; price?: string; quantity?: string; imageUrl?: string; uploadedImageUrl?: string };

/** The items on a payment. Works inside any form that keeps them under `products`. */
export function ProductLines() {
  const form = useFormContext<{ products?: Product[] }>();
  const products = form.watch("products") ?? [];
  const set = (next: Product[]) => form.setValue("products", next, { shouldValidate: form.formState.isSubmitted });
  return <div className="grid gap-3">
    {products.map((product, index) => <fieldset key={index} className="line-item">
      <legend className="sr-only">Product {index + 1}</legend>
      <FormField control={form.control} name={`products.${index}.name`} render={({ field }) => <FormItem>
        <FormLabel>Product name</FormLabel>
        <FormControl><Input placeholder="Coffee" {...field}/></FormControl>
        <FormMessage/>
      </FormItem>}/>
      <FormField control={form.control} name={`products.${index}.price`} render={({ field }) => <FormItem>
        <FormLabel>Price (optional)</FormLabel>
        <FormControl><NumberInput step={0.01} min="0" placeholder="0.00" {...field}/></FormControl>
        <FormMessage/>
      </FormItem>}/>
      <FormField control={form.control} name={`products.${index}.quantity`} render={({ field }) => <FormItem>
        <FormLabel>Quantity (optional)</FormLabel>
        <FormControl><NumberInput step={1} min="1" placeholder="1" {...field}/></FormControl>
        <FormMessage/>
      </FormItem>}/>
      <ImagePick label="Product picture" value={{ url: product.imageUrl, uploadedUrl: product.uploadedImageUrl }} error={form.formState.errors.products?.[index]?.imageUrl?.message}
        onChange={picture => set(products.map((item, i) => i === index ? { ...item, imageUrl: picture.url ?? "", uploadedImageUrl: picture.uploadedUrl } : item))}/>
      <button type="button" className="desk-icon" aria-label={`Remove product ${index + 1}`} onClick={() => set(products.filter((_, i) => i !== index))}><X/></button>
    </fieldset>)}
    <Button type="button" variant="outline" onClick={() => form.setValue("products", [...products, { name: "" }])}><Plus/>Add a product</Button>
  </div>;
}

/** A field with a problem may sit inside a closed fold: open them so it can be seen. */
export function showProblems() {
  document.querySelectorAll<HTMLDetailsElement>("form details.fold").forEach(fold => { fold.open = true; });
}
