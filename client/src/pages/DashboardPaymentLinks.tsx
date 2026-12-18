import { SettlementPicker } from "@/components/SettlementPicker";
import { destinations, settlementFields, type Destination } from "@shared/settlement";
import { TokenLogo } from "@/components/TokenLogo";
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { DashboardHeader } from "@/components/DashboardHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, Link2, Copy, Code2, ExternalLink, Loader2, Share2, Twitter, Image as ImageIcon, X, Upload } from "lucide-react";
import { useMerchantPremium } from "@/hooks/useMerchantPremium";
import { useAdmin } from "@/hooks/useAdmin";
import { SiInstagram, SiDiscord, SiFacebook } from "react-icons/si";
import { useLocation } from "wouter";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useTestMode } from "@/hooks/useTestMode";
import type { Payment } from "@shared/schema";
import { Label } from "@/components/ui/label";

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

const linkStatus: Record<string, [string, string]> = {
  created: ["Open", "border-sky-200 bg-sky-50 text-sky-800"],
  pending: ["Awaiting transfer", "border-amber-200 bg-amber-50 text-amber-800"],
  confirmed: ["Paid", "border-emerald-200 bg-emerald-50 text-emerald-800"],
  failed: ["Failed", "border-red-200 bg-red-50 text-red-700"],
  expired: ["Expired", "border-stone-200 bg-stone-100 text-stone-600"],
  refunded: ["Refunded", "border-violet-200 bg-violet-50 text-violet-800"],
};
const isOpenLink = (status: string) => status === "created" || status === "pending";

export default function DashboardPaymentLinks() {
  const { testMode } = useTestMode();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { premium, isPremium, isLoading: premiumLoading } = useMerchantPremium();
  const { isAdmin, isLoading: isAdminLoading } = useAdmin();
  
  // Check if premium is active (including canceled subscriptions until expiry)
  // Also check plan type directly and admin status
  const hasActivePremium = isPremium || 
    premium?.plan === "premium" || 
    premium?.plan === "enterprise" ||
    (premium?.status === "canceled" && premium?.expiresAt && new Date(premium.expiresAt) > new Date());
  
  const canSendEmails = isAdmin || hasActivePremium;
  const [open, setOpen] = useState(false);

  // Debug logging
  useEffect(() => {
    if (open) {
      console.log('[PaymentLinks] Email checkbox debug:', {
        isAdmin,
        isAdminLoading,
        isPremium,
        premiumLoading,
        premiumPlan: premium?.plan,
        premiumStatus: premium?.status,
        expiresAt: premium?.expiresAt,
        hasActivePremium,
        canSendEmails,
      });
    }
  }, [open, isAdmin, isAdminLoading, isPremium, premiumLoading, premium, hasActivePremium, canSendEmails]);

  const { data: payments = [], isLoading } = useQuery<Payment[]>({
    queryKey: ["/api/payments"],
  });

  // Filter payments that are payment links (have description or are created via payment links)
  // For v1, we'll treat all payments as potential payment links
  const paymentLinks = payments.filter((p) => p.isTest === testMode || p.isTest === undefined);

  const [productImagePreviews, setProductImagePreviews] = useState<Array<{ url?: string; uploadedUrl?: string }>>([]);
  const [uploadingImages, setUploadingImages] = useState<boolean[]>([]);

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

  const handleImageUpload = async (file: File, index: number) => {
    setUploadingImages((prev) => {
      const newState = [...prev];
      newState[index] = true;
      return newState;
    });

    try {
      const formData = new FormData();
      formData.append("image", file);

      const response = await fetch("/api/payments/product-image", {
        method: "POST",
        body: formData,
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Failed to upload image");
      }

      const data = await response.json();
      
      // Update preview
      const newPreviews = [...productImagePreviews];
      if (!newPreviews[index]) {
        newPreviews[index] = {};
      }
      newPreviews[index].uploadedUrl = data.url;
      setProductImagePreviews(newPreviews);

      // Update form value
      const currentImages = form.getValues("productImages") || [];
      const updatedImages = [...currentImages];
      if (!updatedImages[index]) {
        updatedImages[index] = {};
      }
      updatedImages[index].uploadedUrl = data.url;
      updatedImages[index].url = ""; // Clear URL if uploaded
      form.setValue("productImages", updatedImages);

      toast({
        title: "Image uploaded",
        description: "Product image uploaded successfully",
      });
    } catch (error) {
      toast({
        title: "Upload failed",
        description: error instanceof Error ? error.message : "Failed to upload image",
        variant: "destructive",
      });
    } finally {
      setUploadingImages((prev) => {
        const newState = [...prev];
        newState[index] = false;
        return newState;
      });
    }
  };

  const removeProductImage = (index: number) => {
    const newPreviews = [...productImagePreviews];
    newPreviews[index] = {};
    setProductImagePreviews(newPreviews);

    const currentImages = form.getValues("productImages") || [];
    const updatedImages = [...currentImages];
    updatedImages[index] = {};
    form.setValue("productImages", updatedImages);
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
      setProductImagePreviews([]);
      setOpen(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create payment link",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: CreatePaymentLinkFormData) => {
    createPaymentLinkMutation.mutate(data);
  };

  const copyPaymentLink = (paymentId: string) => {
    const link = `${window.location.origin}/pay/${paymentId}`;
    navigator.clipboard.writeText(link);
    toast({
      title: "Copied",
      description: "Payment link copied to clipboard",
    });
  };

  // Pay button for any website: a plain link, so it needs no script and works in site builders.
  const copyEmbedButton = (payment: Payment) => {
    const label = `Pay ${parseFloat(payment.amount)} ${payment.currency}`;
    const html = `<a href="${getPaymentLink(payment.id)}" target="_blank" rel="noopener" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#5a0124;color:#fff;font:600 15px/1.2 system-ui,sans-serif;text-decoration:none">${label}</a>`;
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

  const style = {
    "--sidebar-width": "var(--sidebar-width-expanded, 260px)",
    "--sidebar-width-icon": "var(--sidebar-width-collapsed, 72px)",
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full">
        <DashboardSidebar />
        <div className="flex flex-col flex-1 overflow-hidden">
          <DashboardHeader
            title="Payment Links"
            subtitle="Create checkout pages in a few clicks"
            rightContent={
              <Dialog open={open} onOpenChange={setOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="w-4 h-4 mr-2" />
                    <span className="hidden sm:inline">Create payment link</span><span className="sm:hidden">New link</span>
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md max-h-[90vh] flex flex-col p-0">
                  <DialogHeader className="flex-shrink-0 px-6 pt-6">
                    <DialogTitle>Create Payment Link</DialogTitle>
                    <DialogDescription>
                      Create a shareable payment link. Customers will be redirected to a secure checkout page.
                    </DialogDescription>
                  </DialogHeader>
                  <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col flex-1 min-h-0">
                      <div className="flex-1 overflow-y-auto px-6 space-y-4">
                      <SettlementPicker test={testMode} value={form.watch("currency")} choose={choice=>form.setValue("currency",choice,{shouldValidate:true})} wallet={form.watch("solanaWallet")} setWallet={wallet=>form.setValue("solanaWallet",wallet)} error={form.formState.errors.currency?.message}/>
                      <FormField
                        control={form.control}
                        name="amount"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Amount</FormLabel>
                            <FormControl>
                              <NumberInput
                                step={0.01}
                                min="0"
                                placeholder="0.00"
                                {...field}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="description"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Product name / Description (optional)</FormLabel>
                            <FormControl>
                              <Textarea
                                placeholder="Premium subscription, Order #123, etc."
                                className="resize-none"
                                {...field}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      
                      {/* Product Images Section - Always Visible */}
                      <div className="space-y-4 pt-2 border-t">
                        <div className="flex items-center gap-2">
                          <ImageIcon className="w-4 h-4" />
                          <Label className="text-base font-medium">Product Images</Label>
                          <span className="text-muted-foreground text-xs font-normal">(optional, max 2)</span>
                        </div>
                          {[0, 1].map((index) => (
                            <div key={index} className="space-y-2 p-4 border rounded-lg">
                              <Label>Product {index + 1} Image</Label>
                              <div className="space-y-2">
                                {/* Image Preview */}
                                {(productImagePreviews[index]?.uploadedUrl || form.watch(`productImages.${index}.url`)) && (
                                  <div className="relative w-full h-32 border rounded-lg overflow-hidden bg-muted">
                                    <img
                                      src={productImagePreviews[index]?.uploadedUrl || form.watch(`productImages.${index}.url`) || ""}
                                      alt={`Product ${index + 1}`}
                                      className="w-full h-full object-cover"
                                      onError={(e) => {
                                        e.currentTarget.src = "";
                                      }}
                                    />
                                    <Button
                                      type="button"
                                      variant="destructive"
                                      size="sm"
                                      className="absolute top-2 right-2"
                                      onClick={() => removeProductImage(index)}
                                    >
                                      <X className="w-4 h-4" />
                                    </Button>
                                  </div>
                                )}
                                
                                {/* Upload or URL Input */}
                                <div className="flex gap-2">
                                  <div className="flex-1">
                                    <Input
                                      type="file"
                                      accept="image/*"
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) {
                                          handleImageUpload(file, index);
                                        }
                                      }}
                                      disabled={uploadingImages[index]}
                                      className="hidden"
                                      id={`product-image-upload-${index}`}
                                    />
                                    <Label
                                      htmlFor={`product-image-upload-${index}`}
                                      className="cursor-pointer"
                                    >
                                      <Button
                                        type="button"
                                        variant="outline"
                                        className="w-full"
                                        disabled={uploadingImages[index]}
                                        asChild
                                      >
                                        <span>
                                          {uploadingImages[index] ? (
                                            <>
                                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                              Uploading...
                                            </>
                                          ) : (
                                            <>
                                              <Upload className="w-4 h-4 mr-2" />
                                              Upload Image
                                            </>
                                          )}
                                        </span>
                                      </Button>
                                    </Label>
                                  </div>
                                  <div className="flex-1">
                                    <FormField
                                      control={form.control}
                                      name={`productImages.${index}.url` as any}
                                      render={({ field }) => (
                                        <FormItem>
                                          <FormControl>
                                            <Input
                                              placeholder="Or paste image URL"
                                              {...field}
                                              value={field.value || ""}
                                              onChange={(e) => {
                                                field.onChange(e);
                                                // Update preview
                                                const newPreviews = [...productImagePreviews];
                                                if (!newPreviews[index]) {
                                                  newPreviews[index] = {};
                                                }
                                                newPreviews[index].url = e.target.value;
                                                setProductImagePreviews(newPreviews);
                                              }}
                                            />
                                          </FormControl>
                                          <FormMessage />
                                        </FormItem>
                                      )}
                                    />
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                      </div>

                      <FormField
                        control={form.control}
                        name="customerEmail"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Customer email (optional)</FormLabel>
                            <FormControl>
                              <Input
                                type="email"
                                placeholder="customer@example.com"
                                {...field}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      {canSendEmails && (
                        <FormField
                          control={form.control}
                          name="sendPaymentEmail"
                          render={({ field }) => (
                            <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                              <FormControl>
                                <Checkbox
                                  checked={field.value || false}
                                  onCheckedChange={(checked) => {
                                    field.onChange(checked === true);
                                  }}
                                />
                              </FormControl>
                              <div className="space-y-1 leading-none">
                                <FormLabel className="text-sm font-normal cursor-pointer">
                                  Send payment confirmation email
                                </FormLabel>
                                <p className="text-xs text-muted-foreground">
                                  {form.watch("customerEmail")
                                    ? "Emails are optional and sent only if enabled."
                                    : "Enter customer email above to enable email notifications."}
                                </p>
                              </div>
                            </FormItem>
                          )}
                        />
                      )}
                      <FormField
                        control={form.control}
                        name="expiresInMinutes"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Expiry (optional)</FormLabel>
                            <FormControl>
                              <div className="flex items-center gap-2">
                                <NumberInput
                                  step={1}
                                  min="1"
                                  placeholder="30"
                                  {...field}
                                  className="flex-1"
                                />
                                <span className="text-sm text-muted-foreground whitespace-nowrap">minutes</span>
                              </div>
                            </FormControl>
                            <FormMessage />
                            <p className="text-xs text-muted-foreground">
                              Leave empty to use default (30 minutes)
                            </p>
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="merchantFeePercentage"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Merchant Fee Percentage (optional)</FormLabel>
                            <FormControl>
                              <div className="flex items-center gap-2">
                                <NumberInput
                                  step={0.01}
                                  min="0"
                                  max="100"
                                  placeholder="0.00"
                                  {...field}
                                  className="flex-1"
                                />
                                <span className="text-sm text-muted-foreground whitespace-nowrap">%</span>
                              </div>
                            </FormControl>
                            <FormMessage />
                            <p className="text-xs text-muted-foreground">
                              Optional fee percentage you will earn from this payment. This fee will be added to the customer's total.
                            </p>
                          </FormItem>
                        )}
                      />
                      </div>
                      <div className="flex-shrink-0 flex justify-end gap-3 pt-4 pb-6 px-6 border-t">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setOpen(false)}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="submit"
                          disabled={createPaymentLinkMutation.isPending}
                        >
                          {createPaymentLinkMutation.isPending && (
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          )}
                          Create payment link
                        </Button>
                      </div>
                    </form>
                  </Form>
                </DialogContent>
              </Dialog>
            }
          />

          <main className="flex-1 overflow-auto p-4 lg:p-6">
            <div className="max-w-7xl mx-auto space-y-6">
              {!isLoading && paymentLinks.length === 0 ? (
                <Card>
                  <CardContent className="flex flex-col items-center justify-center py-16 px-4">
                    <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
                      <Link2 className="w-8 h-8 text-muted-foreground" />
                    </div>
                    <h3 className="text-lg font-semibold mb-2">Create a checkout page in a few clicks</h3>
                    <p className="text-muted-foreground text-center mb-6 max-w-md">
                      {testMode 
                        ? "Create test payment links to accept payments. Share the link with customers to collect USDC or EURC payments."
                        : "Create payment links to accept payments. Share the link with customers to collect USDC or EURC payments."}
                    </p>
                    <Button onClick={() => setOpen(true)}>
                      <Plus className="w-4 h-4 mr-2" />
                      {testMode ? "Create test payment link" : "Create payment link"}
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle>Payment Links</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {isLoading ? (
                      <div className="flex items-center justify-center py-12">
                        <Loader2 className="w-6 h-6 animate-spin" />
                      </div>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Amount</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Link</TableHead>
                            <TableHead>Created</TableHead>
                            <TableHead>Share</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {paymentLinks.map((payment) => (
                            <TableRow key={payment.id}>
                              <TableCell className="font-medium">
                                <TokenLogo currency={payment.currency}/> {parseFloat(payment.amount).toLocaleString("en-US", {
                                  minimumFractionDigits: 2,
                                })} {payment.currency}
                              </TableCell>
                              <TableCell>{payment.description || "no description"}</TableCell>
                              <TableCell>
                                <Badge variant="outline" className={linkStatus[payment.status]?.[1] ?? ""}>
                                  {linkStatus[payment.status]?.[0] ?? payment.status}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                {isOpenLink(payment.status) ? <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => copyPaymentLink(payment.id)}
                                  className="gap-2"
                                >
                                  <Link2 className="w-4 h-4" />
                                  Copy link
                                </Button> : <Button variant="ghost" size="sm" onClick={() => setLocation(`/dashboard/payments/${payment.id}`)}>
                                  View payment
                                </Button>}
                              </TableCell>
                              <TableCell className="text-muted-foreground">
                                {new Date(payment.createdAt).toLocaleDateString()}
                              </TableCell>
                              <TableCell>
                                {isOpenLink(payment.status) ? <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="gap-2"
                                    >
                                      <Share2 className="w-4 h-4" />
                                      Share
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem onClick={() => copyEmbedButton(payment)}>
                                      <Code2 className="w-4 h-4 mr-2" />
                                      Copy pay button (HTML)
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => shareToTwitter(payment)}>
                                      <Twitter className="w-4 h-4 mr-2" />
                                      Share on Twitter
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => shareToInstagram(payment)}>
                                      <SiInstagram className="w-4 h-4 mr-2" />
                                      Share on Instagram
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => shareToDiscord(payment)}>
                                      <SiDiscord className="w-4 h-4 mr-2" />
                                      Share on Discord
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => shareToFacebook(payment)}>
                                      <SiFacebook className="w-4 h-4 mr-2" />
                                      Share on Facebook
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu> : <span className="text-xs text-muted-foreground">Closed</span>}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

