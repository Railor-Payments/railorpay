import { z } from "zod";

export const checkoutBrandSchema = z.object({
  enabled: z.boolean(),
  color: z.string().regex(/^#[a-f0-9]{6}$/i),
  email: z.string().trim().max(254).email().or(z.literal("")),
}).strict();
export type CheckoutBrand = z.infer<typeof checkoutBrandSchema>;
export const defaultBrand: CheckoutBrand = {enabled:false,color:"#231e24",email:""};

export function parseBrand(value?:string):CheckoutBrand {
  try {return checkoutBrandSchema.parse(JSON.parse(value ?? ""))}
  catch {return defaultBrand}
}

export function brandForeground(hex:string) {
  const [r,g,b]=[1,3,5].map(offset=>{
    const v=parseInt(hex.slice(offset,offset+2),16)/255;
    return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;
  });
  return 0.2126*r+0.7152*g+0.0722*b>0.179?"#000":"#fff";
}