import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link } from "wouter";
import { ArrowUpRight, Code2, ExternalLink, Link2, Plus, Share2 } from "lucide-react";
import { SiInstagram, SiDiscord, SiFacebook, SiX } from "react-icons/si";
import type { Payment } from "@shared/schema";
import { destinations, settlementFields } from "@shared/settlement";
import { SettlementPicker } from "@/components/SettlementPicker";
import { Page } from "@/components/desk/Page";
import { ProjectPick } from "@/components/desk/ProjectPick";
import { AmountInput, ImagePick, showProblems } from "@/components/desk/fields";
import { Amount, Blank, CopyButton, Failed, Pane, RowsWait, Status, useNew } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAdmin } from "@/hooks/useAdmin";
import { useMerchantPremium } from "@/hooks/useMerchantPremium";
import { useTestMode } from "@/hooks/useTestMode";
import { useToast } from "@/hooks/use-toast";
import { problemOf } from "@/lib/problem";
import { apiRequest } from "@/lib/queryClient";

const createPaymentLinkSchema = z.object({
  currency: z.enum(destinations),
  solanaWallet:z.string().optional(),
  amount: z.string().min(1, "Amount is required").refine(
    (val) => !isNaN(parseFloat(val)) && parseFloat(val) > 0,
    "Amount must be a positive number"
  ),
  description: z.string().optional(),
  customerEmail: z.string().email("Invalid email").optional().or(z.literal("")),
  sendPaymentEmail: z.boolean().optional(),
  expiresInMinutes: z.string().optional().refine(
    (val) => !val || (!isNaN(parseFloat(val)) && parseFloat(val) > 0),
    "Expiry must be a positive number"
  ),
  projectId: z.string().nullable().optional(),
  merchantFeePercentage: z.string().optional().refine(
    (val) => !val || (!isNaN(parseFloat(val)) && parseFloat(val) >= 0 && parseFloat(val) <= 100),
    "Fee percentage must be between 0 and 100"
  ),
  productImages: z.array(z.object({
    url: z.string().url("Invalid URL").optional().or(z.literal("")),
    uploadedUrl: z.string().url().optional(),
  })).max(2, "Maximum 2 products allowed").optional(),
});

type CreatePaymentLinkFormData = z.infer<typeof createPaymentLinkSchema>;

const isOpenLink = (status: string) => status === "created" || status === "pending";

export default function DashboardPaymentLinks() {
  const { testMode } = useTestMode();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { premium, isPremium } = useMerchantPremium();
  const { isAdmin } = useAdmin();
  
  // Check if premium is active (including canceled subscriptions until expiry)
  // Also check plan type directly and admin status
  const hasActivePremium = isPremium || 
    premium?.plan === "premium" || 
    premium?.plan === "enterprise" ||
    (premium?.status === "canceled" && premium?.expiresAt && new Date(premium.expiresAt) > new Date());
  
  const canSendEmails = isAdmin || hasActivePremium;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const { data: payments = [], isLoading, isError, refetch } = useQuery<Payment[]>({
    queryKey: ["/api/payments"],
  });

  // Filter payments that are payment links (have description or are created via payment links)
  // For v1, we'll treat all payments as potential payment links
  const paymentLinks = payments.filter((p) => p.isTest === testMode || p.isTest === undefined);

  const form = useForm<CreatePaymentLinkFormData>({
    resolver: zodResolver(createPaymentLinkSchema),
    defaultValues: {

      amount: "",
      description: "",
      customerEmail: "",
      sendPaymentEmail: false,
      expiresInMinutes: "",
      merchantFeePercentage: "",
      productImages: [],
    },
  });

  const images = form.watch("productImages") ?? [];
  const setImage = (index: number, picture: { url?: string; uploadedUrl?: string }) => {
    const next = [0, 1].map(i => i === index ? picture : images[i] ?? {});
    form.setValue("productImages", next, { shouldValidate: form.formState.isSubmitted });
  };

  const createPaymentLinkMutation = useMutation({
    mutationFn: async (data: CreatePaymentLinkFormData) => {
      // Prepare product images metadata
      const productImages = data.productImages?.filter(img => img.url || img.uploadedUrl) || [];
      const metadata: any = {};
      
      if (productImages.length > 0) {
        metadata.productImages = productImages.map(img => img.uploadedUrl || img.url).filter(Boolean);
      }

      // Include email flag in metadata if checkbox is checked
      if (data.sendPaymentEmail === true) {
        metadata.sendPaymentEmail = true;
      }

      const response = await apiRequest("POST", "/api/payments", {
        amount: data.amount,
        ...settlementFields(data.currency,testMode,data.solanaWallet),
        description: data.description || undefined,
        customerEmail: data.customerEmail || undefined,
        expiresInMinutes: data.expiresInMinutes ? parseInt(data.expiresInMinutes, 10) : undefined,
        merchantFeePercentage: data.merchantFeePercentage ? parseFloat(data.merchantFeePercentage) : undefined,
        isTest: testMode,
        projectId: data.projectId || undefined,
        metadata: Object.keys(metadata).length > 0 ? JSON.stringify(metadata) : undefined,
      });
      return await response.json();
    },
    onSuccess: async (data: Payment) => {
      // Generate payment link URL
      const paymentLink = `${window.location.origin}/checkout/${data.id}`;
      
      // Auto-copy to clipboard
      try {
        await navigator.clipboard.writeText(paymentLink);
        toast({
          title: "Payment Link Created",
          description: "Payment link copied to clipboard",
        });
      } catch (err) {
        // Clipboard API failed, show regular toast
        toast({
          title: "Payment Link Created",
          description: "Your payment link is ready to share.",
        });
      }
      
      queryClient.invalidateQueries({ queryKey: ["/api/payments"] });
      form.reset();
      setOpen(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: problemOf(error, "The payment link was not created."),
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: CreatePaymentLinkFormData) => {
    createPaymentLinkMutation.mutate(data);
  };

  // Pay button for any website: a plain link, so it needs no script and works in site builders.
  const copyEmbedButton = (payment: Payment) => {
    const label = `Pay ${parseFloat(payment.amount)} ${payment.currency}`;
    const html = `<a href="${getPaymentLink(payment.id)}" target="_blank" rel="noopener" style="display:inline-block;padding:12px 22px;border-radius:2px;background:#0a0d14;color:#fff;font:500 16px/1.2 system-ui,sans-serif;text-decoration:none">${label}</a>`;
    navigator.clipboard.writeText(html);
    toast({ title: "Pay button copied", description: "Paste the HTML into your website, Notion embed or site builder." });
  };

  const getPaymentLink = (paymentId: string) => {
    return `${window.location.origin}/pay/${paymentId}`;
  };

  const getShareMessage = (payment: Payment) => {
    const description = payment.description || "this item";
    return `Hey! This is from where you can pay for ${description}`;
  };

  const shareToTwitter = (payment: Payment) => {
    const link = getPaymentLink(payment.id);
    const message = getShareMessage(payment);
    const shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(message)}&url=${encodeURIComponent(link)}`;
    window.open(shareUrl, "_blank", "width=550,height=420");
  };

  const shareToInstagram = (payment: Payment) => {
    const link = getPaymentLink(payment.id);
    const message = getShareMessage(payment);
    // Instagram doesn't have a direct web share URL, so we'll copy to clipboard with message
    const fullMessage = `${message} ${link}`;
    navigator.clipboard.writeText(fullMessage);
    toast({
      title: "Copied",
      description: "Payment link and message copied to clipboard. Paste it in your Instagram post!",
    });
  };

  const shareToDiscord = (payment: Payment) => {
    const link = getPaymentLink(payment.id);
    const message = getShareMessage(payment);
    const fullMessage = `${message} ${link}`;
    navigator.clipboard.writeText(fullMessage);
    toast({
      title: "Copied",
      description: "Payment link and message copied to clipboard. Paste it in Discord!",
    });
  };

  const shareToFacebook = (payment: Payment) => {
    const link = getPaymentLink(payment.id);
    const shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}&quote=${encodeURIComponent(getShareMessage(payment))}`;
    window.open(shareUrl, "_blank", "width=550,height=420");
  };

  useNew(() => setOpen(true));
  const settlement = form.watch("currency");
  const filters = [["all", "All"], ["open", "Open"], ["confirmed", "Paid"], ["expired", "Expired"]] as const;
  const inFilter = (payment: Payment, value: string) => value === "all" || (value === "open" ? isOpenLink(payment.status) : payment.status === value);
  const term = search.trim().toLowerCase();
  const shown = paymentLinks.filter(payment => inFilter(payment, filter) && (!term || [payment.id, payment.description, payment.customerEmail].some(text => text?.toLowerCase().includes(term))));

  return <Page title="Payment links" search={search} onSearch={setSearch} searchLabel="Search links" actions={<Button onClick={() => setOpen(true)}><Plus/>Create payment link</Button>}>
    <div className="chips" role="group" aria-label="Filter by status">{filters.map(([value, label]) =>
      <button type="button" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}{!isLoading && <span className="ml-2 opacity-80">{paymentLinks.filter(payment => inFilter(payment, value)).length}</span>}</button>)}</div>

    <Pane flush>
      {isLoading ? <RowsWait rows={6}/>
        : isError ? <Failed retry={() => void refetch()}>Payment links could not load.</Failed>
        : !paymentLinks.length ? <Blank icon={Link2} title="Create a checkout page in a few clicks" action={{ label: testMode ? "Create test payment link" : "Create payment link", onClick: () => setOpen(true) }}>Share the link with a customer to collect USDC or EURC.</Blank>
        : !shown.length ? <Blank title="No links match">Try another status filter or clear the search.</Blank>
        : <div className="sheet"><Table>
          <TableHeader><TableRow><TableHead>For</TableHead><TableHead className="text-right">Amount</TableHead><TableHead>Status</TableHead><TableHead>Created</TableHead><TableHead><span className="sr-only">Link actions</span></TableHead></TableRow></TableHeader>
          <TableBody>{shown.map(payment => <TableRow key={payment.id}>
            <TableCell>
              <Link href={`/dashboard/payments/${payment.id}`} className="block truncate font-medium underline-offset-4 hover:underline sm:max-w-[34ch]">{payment.description || "No description"}</Link>
              {payment.customerEmail && <span className="block truncate text-sm text-[var(--text-3)] sm:max-w-[34ch]">{payment.customerEmail}</span>}
            </TableCell>
            <TableCell data-end="true" className="text-right"><Amount value={payment.amount} currency={payment.currency}/></TableCell>
            <TableCell><Status value={payment.status} label={payment.status === "pending" ? "Awaiting transfer" : undefined}/></TableCell>
            <TableCell data-end="true" className="text-[var(--text-2)]">{new Date(payment.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</TableCell>
            <TableCell data-full="true">
              {isOpenLink(payment.status) ? <div className="sheet-acts">
                <CopyButton text={getPaymentLink(payment.id)} label="Copy link"/>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild><Button variant="outline" size="sm"><Share2/>Share</Button></DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild><a href={getPaymentLink(payment.id)} target="_blank" rel="noopener noreferrer"><ExternalLink/>Open checkout</a></DropdownMenuItem>
                    <DropdownMenuItem onClick={() => copyEmbedButton(payment)}><Code2/>Copy pay button (HTML)</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => shareToTwitter(payment)}><SiX/>Share on X</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => shareToInstagram(payment)}><SiInstagram/>Share on Instagram</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => shareToDiscord(payment)}><SiDiscord/>Share on Discord</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => shareToFacebook(payment)}><SiFacebook/>Share on Facebook</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div> : <div className="sheet-acts"><Link href={`/dashboard/payments/${payment.id}`} className="pane-link">View payment<ArrowUpRight/></Link></div>}
            </TableCell>
          </TableRow>)}</TableBody>
        </Table></div>}
    </Pane>

    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Create a payment link</DialogTitle>
          <DialogDescription>Your customer opens it and pays on a secure checkout page.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit, showProblems)} className="form">
            <FormField control={form.control} name="amount" render={({ field }) => <FormItem>
              <FormLabel>Amount</FormLabel>
              <FormControl><AmountInput {...field} currency={settlement?.split("_")[0]}/></FormControl>
              <FormMessage/>
            </FormItem>}/>

            <SettlementPicker test={testMode} value={settlement} choose={choice => form.setValue("currency", choice, { shouldValidate: true })} wallet={form.watch("solanaWallet")} setWallet={wallet => form.setValue("solanaWallet", wallet)} error={form.formState.errors.currency?.message}/>

            <FormField control={form.control} name="description" render={({ field }) => <FormItem>
              <FormLabel>What is it for? (optional)</FormLabel>
              <FormControl><Input placeholder="Order 123" {...field}/></FormControl>
              <FormMessage/>
            </FormItem>}/>

            <ProjectPick value={form.watch("projectId") ?? null} onChange={projectId => form.setValue("projectId", projectId)} none="No project"/>

            <FormField control={form.control} name="customerEmail" render={({ field }) => <FormItem>
              <FormLabel>Customer email (optional)</FormLabel>
              <FormControl><Input type="email" placeholder="customer@example.com" {...field}/></FormControl>
              <FormMessage/>
              {canSendEmails && <FormField control={form.control} name="sendPaymentEmail" render={({ field: send }) =>
                <label className="check pt-2"><input type="checkbox" checked={send.value || false} onChange={event => send.onChange(event.target.checked)}/><span>Send payment confirmation email{!form.watch("customerEmail") && <small>Needs a customer email above.</small>}</span></label>}/>}
            </FormItem>}/>

            <details className="fold">
              <summary>Pictures, expiry and your fee</summary>
              <div className="form">
                <div className="grid gap-3">{[0, 1].map(index => <ImagePick key={index} label={index ? "Second picture" : "Checkout picture"} value={images[index]} onChange={picture => setImage(index, picture)} error={form.formState.errors.productImages?.[index]?.url?.message}/>)}</div>
                <div className="form-pair">
                  <FormField control={form.control} name="expiresInMinutes" render={({ field }) => <FormItem>
                    <FormLabel>Expires after (minutes)</FormLabel>
                    <FormControl><NumberInput step={1} min="1" placeholder="30" {...field}/></FormControl>
                    <FormMessage/>
                    <p className="hint">30 minutes when left empty.</p>
                  </FormItem>}/>
                  <FormField control={form.control} name="merchantFeePercentage" render={({ field }) => <FormItem>
                    <FormLabel>Your fee (%)</FormLabel>
                    <FormControl><NumberInput step={0.01} min="0" max="100" placeholder="0.00" {...field}/></FormControl>
                    <FormMessage/>
                    <p className="hint">Added to the customer’s total. You earn it.</p>
                  </FormItem>}/>
                </div>
              </div>
            </details>

            <div className="dlg-foot">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createPaymentLinkMutation.isPending}>{createPaymentLinkMutation.isPending ? "Creating…" : "Create payment link"}</Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  </Page>;
}
