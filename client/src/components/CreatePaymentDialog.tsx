import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { destinations, settlementFields } from "@shared/settlement";
import { SettlementPicker } from "@/components/SettlementPicker";
import { AmountInput, ImagePick, ProductLines, showProblems } from "@/components/desk/fields";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useTestMode } from "@/hooks/useTestMode";
import { apiRequest } from "@/lib/queryClient";

const createPaymentSchema = z.object({
  amount: z.string().min(1, "Amount is required").refine(
    (val) => !isNaN(parseFloat(val)) && parseFloat(val) > 0,
    "Amount must be a positive number"
  ),
  solanaWallet: z.string().optional(),
  settlementCurrency: z.enum(destinations),
  description: z.string().optional(),
  customerEmail: z.string().email("Invalid email").optional().or(z.literal("")),
  expiresInMinutes: z.string().optional().refine(
    (val) => !val || (!isNaN(parseFloat(val)) && parseFloat(val) > 0),
    "Expiry must be a positive number"
  ),
  expiryUnit: z.enum(["minutes", "hours", "days", "months"]).optional(),
  productImages: z.array(z.object({
    url: z.string().url("Invalid URL").optional().or(z.literal("")),
    uploadedUrl: z.string().url().optional(),
  })).max(2, "Maximum 2 products allowed").optional(),
  products: z.array(z.object({
    name: z.string().min(1, "Product name is required"),
    price: z.string().optional().refine(
      (val) => !val || (!isNaN(parseFloat(val)) && parseFloat(val) >= 0),
      "Price must be a positive number"
    ),
    quantity: z.string().optional().refine(
      (val) => !val || (!isNaN(parseFloat(val)) && parseFloat(val) > 0 && Number.isInteger(parseFloat(val))),
      "Quantity must be a positive integer"
    ),
    imageUrl: z.string().url("Invalid URL").optional().or(z.literal("")),
    uploadedImageUrl: z.string().url().optional(),
  })).optional(),
});

type CreatePaymentFormData = z.infer<typeof createPaymentSchema>;

export function CreatePaymentDialog() {
  const [open, setOpen] = useState(false);
  const { toast } = useToast();
  const { testMode } = useTestMode();
  const queryClient = useQueryClient();
  const [sendCustomerEmail, setSendCustomerEmail] = useState(false);

  // Check merchant verification status
  const { data: verificationStatus, isLoading: isCheckingVerification } = useQuery<{ verified: boolean }>({
    queryKey: ["/api/merchant/verification"],
    refetchInterval: 30000, // Refetch every 30s
  });

  const isVerified = testMode || verificationStatus?.verified === true;

  const form = useForm<CreatePaymentFormData>({
    resolver: zodResolver(createPaymentSchema),
    defaultValues: {
      amount: "",
      description: "",
      customerEmail: "",
      expiresInMinutes: "",
      expiryUnit: "minutes",
      productImages: [],
      products: [],
    },
  });

  const images = form.watch("productImages") ?? [];
  const setImage = (index: number, picture: { url?: string; uploadedUrl?: string }) => {
    const next = [0, 1].map(i => i === index ? picture : images[i] ?? {});
    form.setValue("productImages", next, { shouldValidate: form.formState.isSubmitted });
  };

  const createPaymentMutation = useMutation({
    mutationFn: async (data: CreatePaymentFormData) => {
      // Convert expiry to minutes based on selected unit
      let expiresInMinutes: number | undefined;
      if (data.expiresInMinutes && data.expiryUnit) {
        const value = parseFloat(data.expiresInMinutes);
        const unit = data.expiryUnit;
        switch (unit) {
          case "minutes":
            expiresInMinutes = value;
            break;
          case "hours":
            expiresInMinutes = value * 60;
            break;
          case "days":
            expiresInMinutes = value * 60 * 24;
            break;
          case "months":
            expiresInMinutes = value * 60 * 24 * 30; // Approximate: 30 days per month
            break;
        }
      }

      // Prepare product images metadata (legacy support)
      const productImages = data.productImages?.filter(img => img.url || img.uploadedUrl) || [];
      const metadata: any = {};

      if (productImages.length > 0) {
        metadata.productImages = productImages.map(img => img.uploadedUrl || img.url).filter(Boolean);
      }

      // Prepare products metadata
      if (data.products && data.products.length > 0) {
        const validProducts = data.products
          .map(product => ({
            name: product.name,
            price: product.price ? parseFloat(product.price) : undefined,
            quantity: product.quantity ? parseInt(product.quantity, 10) : 1,
            imageUrl: product.uploadedImageUrl || product.imageUrl || undefined,
          }))
          .filter(p => p.name); // Only include products with names

        if (validProducts.length > 0) {
          metadata.products = validProducts;
        }
      }

      // Add customer email opt-in flag to metadata (backend checks for sendPaymentEmail)
      if (data.customerEmail && sendCustomerEmail) {
        metadata.sendPaymentEmail = true;
      }

      // Prepare metadata string - always create if we have email opt-in
      const metadataString = Object.keys(metadata).length > 0 ? JSON.stringify(metadata) : undefined;

      // Use the correct endpoint: POST /api/payments (not /api/payments/create)
      // This endpoint uses session-based auth (requireAuth), not API key
      const response = await apiRequest("POST", "/api/payments", {
        amount: data.amount,
        ...settlementFields(data.settlementCurrency,testMode,data.solanaWallet),
        description: data.description || undefined,
        customerEmail: data.customerEmail || undefined,
        expiresInMinutes: expiresInMinutes,
        isTest: testMode,
        metadata: metadataString,
      });
      return await response.json();
    },
    onSuccess: (data) => {
      // Determine if email was sent
      const emailWasSent = sendCustomerEmail && form.getValues('customerEmail');

      toast({
        title: "Payment Created",
        description: emailWasSent
          ? `Payment link created successfully. Email sent to customer - please check spam/junk folder if not received.`
          : `Payment link created successfully. ID: ${data.id.slice(0, 8)}...`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/payments"] });
      form.reset();
      setSendCustomerEmail(false); // Reset the checkbox state
      setOpen(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create payment",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: CreatePaymentFormData) => {
    if (!isVerified) {
      toast({
        title: "Verification Required",
        description: "You must own a Verified Merchant Badge to create payments.",
        variant: "destructive",
      });
      return;
    }
    createPaymentMutation.mutate(data);
  };

  const settlement = form.watch("settlementCurrency");

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <Button data-testid="button-create-payment" disabled={(!testMode && isCheckingVerification) || !isVerified}><Plus/>Create payment</Button>
    </DialogTrigger>
    <DialogContent className="sm:max-w-xl" data-testid="dialog-create-payment">
      <DialogHeader>
        <DialogTitle>Create a payment</DialogTitle>
        <DialogDescription>You get a link to share. Your customer pays on a secure checkout page.</DialogDescription>
      </DialogHeader>
      {!isVerified && !isCheckingVerification && <Alert variant="destructive">
        <AlertTitle>Verification required</AlertTitle>
        <AlertDescription>You must own a Verified Merchant Badge to create payments. Claim your badge in Settings first.</AlertDescription>
      </Alert>}
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit, showProblems)} className="form">
          <FormField control={form.control} name="amount" render={({ field }) => <FormItem>
            <FormLabel>Amount</FormLabel>
            <FormControl><AmountInput {...field} currency={settlement?.split("_")[0]} data-testid="input-amount"/></FormControl>
            <FormMessage/>
          </FormItem>}/>

          <SettlementPicker test={testMode} value={settlement} choose={choice => form.setValue("settlementCurrency", choice, { shouldValidate: true })} wallet={form.watch("solanaWallet")} setWallet={wallet => form.setValue("solanaWallet", wallet)} error={form.formState.errors.settlementCurrency?.message}/>

          <FormField control={form.control} name="description" render={({ field }) => <FormItem>
            <FormLabel>What is it for? (optional)</FormLabel>
            <FormControl><Input placeholder="Order 123" {...field} data-testid="input-description"/></FormControl>
            <FormMessage/>
          </FormItem>}/>

          <FormField control={form.control} name="customerEmail" render={({ field }) => <FormItem>
            <FormLabel>Customer email (optional)</FormLabel>
            <FormControl><Input type="email" placeholder="customer@example.com" {...field} data-testid="input-customer-email"/></FormControl>
            <FormMessage/>
            {field.value?.trim() && <label className="check pt-2"><input type="checkbox" checked={sendCustomerEmail} onChange={event => setSendCustomerEmail(event.target.checked)} data-testid="checkbox-send-customer-email"/><span>Send payment link to customer<small>They receive an email with the payment link.</small></span></label>}
          </FormItem>}/>

          <details className="fold">
            <summary>Products, pictures and expiry</summary>
            <div className="form">
              <ProductLines/>

              <div className="grid gap-3">
                {[0, 1].map(index => <ImagePick key={index} label={index ? "Second picture" : "Checkout picture"} value={images[index]} onChange={picture => setImage(index, picture)} error={form.formState.errors.productImages?.[index]?.url?.message}/>)}
              </div>

              <div>
                <p className="pb-2 text-[.9375rem] font-medium" id="expiry-label">Link expires after</p>
                <div className="grid grid-cols-[minmax(0,1fr)_140px] gap-2">
                  <FormField control={form.control} name="expiresInMinutes" render={({ field }) => <FormItem>
                    <FormControl><NumberInput step={1} min="1" placeholder="30" aria-labelledby="expiry-label" {...field} data-testid="input-expiry"/></FormControl>
                    <FormMessage/>
                  </FormItem>}/>
                  <FormField control={form.control} name="expiryUnit" render={({ field }) => <FormItem>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <SelectTrigger data-testid="select-expiry-unit" aria-label="Expiry unit"><SelectValue placeholder="Unit"/></SelectTrigger>
                      <SelectContent>{["minutes", "hours", "days", "months"].map(unit => <SelectItem key={unit} value={unit}>{unit}</SelectItem>)}</SelectContent>
                    </Select>
                    <FormMessage/>
                  </FormItem>}/>
                </div>
                <p className="hint pt-2">30 minutes when left empty.</p>
              </div>
            </div>
          </details>

          <div className="dlg-foot">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} data-testid="button-cancel">Cancel</Button>
            <Button type="submit" disabled={createPaymentMutation.isPending || !isVerified || (!testMode && isCheckingVerification)} data-testid="button-submit-payment">{createPaymentMutation.isPending ? "Creating…" : "Create payment"}</Button>
          </div>
        </form>
      </Form>
    </DialogContent>
  </Dialog>;
}
