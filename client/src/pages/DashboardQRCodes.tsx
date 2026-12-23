import { useState, type CSSProperties } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link } from "wouter";
import { Download, ExternalLink, Palette, Plus, QrCode, Share2 } from "lucide-react";
import { SiFacebook, SiLinkedin, SiWhatsapp, SiX } from "react-icons/si";
import { destinations, type Destination } from "@shared/settlement";
import { BrandedQRCode, generateBrandedQRCodePNG } from "@/components/BrandedQRCode";
import { SettlementPicker } from "@/components/SettlementPicker";
import { TokenLogo } from "@/components/TokenLogo";
import { Page } from "@/components/desk/Page";
import { AmountInput, ProductLines, showProblems } from "@/components/desk/fields";
import { Blank, CopyButton, Failed, Pane, RowsWait, money, useNew } from "@/components/desk/parts";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { useAuth } from "@/hooks/useAuth";
import { useMerchantPremium } from "@/hooks/useMerchantPremium";
import { useMerchantProfile } from "@/hooks/useMerchantProfile";
import { useTestMode } from "@/hooks/useTestMode";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

const createQRCodeSchema = z.object({
  settlementCurrency:z.enum(destinations),
  solanaWallet:z.string().optional(),
  amountType: z.enum(["fixed", "open"]),
  amount: z.string().optional(),
  description: z.string().optional(),
  expiresInMinutes: z.string().optional().refine(
    (val) => !val || (!isNaN(parseFloat(val)) && parseFloat(val) > 0),
    "Expiry must be a positive number"
  ),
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
}).refine(
  (data) => {
    if (data.amountType === "fixed") {
      return data.amount && !isNaN(parseFloat(data.amount)) && parseFloat(data.amount) > 0;
    }
    return true;
  },
  {
    message: "Amount is required for fixed amount QR codes",
    path: ["amount"],
  }
);

type CreateQRCodeFormData = z.infer<typeof createQRCodeSchema>;

interface QRCodeData {
  destination?: Destination;
  id: string;
  merchantId: string;
  amountType: "fixed" | "open";
  amount: string | null;
  description: string | null;
  isTest: boolean;
  expiresAt: string | null;
  createdAt: string;
}

/** The words the merchant typed, without the product list the server keeps in the same field. */
function wording(qrCode: QRCodeData) {
  const [words, list] = (qrCode.description ?? "").split("__PRODUCTS__:");
  if (words.trim()) return words.trim();
  try { return (JSON.parse(list).products as { name: string }[]).map(product => product.name).join(", "); } catch { return "No description"; }
}
const coin = (qrCode: QRCodeData) => qrCode.destination === "EURC" ? "EURC" : "USDC";

// Light color palette options (light colors that won't hide QR code)
const lightColorPalette = [
  { name: "White", value: "#FFFFFF" },
  { name: "Light Gray", value: "#F5F5F5" },
  { name: "Light Blue", value: "#E3F2FD" },
  { name: "Light Green", value: "#E8F5E9" },
  { name: "Light Yellow", value: "#FFF9C4" },
  { name: "Light Pink", value: "#FCE4EC" },
  { name: "Light Purple", value: "#F3E5F5" },
  { name: "Light Orange", value: "#FFF3E0" },
  { name: "Light Cyan", value: "#E0F7FA" },
  { name: "Light Mint", value: "#E0F2F1" },
];

// Foreground color palette (darker colors for QR code pattern)
const fgColorPalette = [
  { name: "Black", value: "#000000" },
  { name: "Dark Gray", value: "#424242" },
  { name: "Dark Blue", value: "#1976D2" },
  { name: "Dark Green", value: "#388E3C" },
  { name: "Dark Red", value: "#D32F2F" },
  { name: "Dark Purple", value: "#7B1FA2" },
  { name: "Dark Brown", value: "#5D4037" },
  { name: "Navy", value: "#0D47A1" },
];

export default function DashboardQRCodes() {
  const { isPremium } = useMerchantPremium();
  const { testMode } = useTestMode();
  const { merchant } = useAuth();
  const recipient = merchant?.receivingAddress || merchant?.walletAddress;
  const { logoUrl } = useMerchantProfile();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  
  // Color customization state (per QR code)
  const [qrColors, setQrColors] = useState<Record<string, { fgColor: string; bgColor: string }>>({});
  const [showColorPicker, setShowColorPicker] = useState<Record<string, boolean>>({});
  
  // Get colors for a specific QR code
  const getQrColors = (qrId: string) => {
    return qrColors[qrId] || { fgColor: "#000000", bgColor: "#FFFFFF" };
  };
  
  // Set colors for a specific QR code
  const setQrColorsForId = (qrId: string, colors: { fgColor?: string; bgColor?: string }) => {
    setQrColors(prev => ({
      ...prev,
      [qrId]: { ...getQrColors(qrId), ...colors }
    }));
  };
  
  // Toggle color picker for a specific QR code
  const toggleColorPicker = (qrId: string) => {
    setShowColorPicker(prev => ({
      ...prev,
      [qrId]: !prev[qrId]
    }));
  };

  const { data: qrCodes = [], isLoading, isError, refetch } = useQuery<QRCodeData[]>({
    queryKey: ["/api/qr-codes"],
    enabled: !!merchant,
  });

  // Filter QR codes by test mode
  const filteredQRCodes = qrCodes.filter((qr) => qr.isTest === testMode);

  const form = useForm<CreateQRCodeFormData>({
    resolver: zodResolver(createQRCodeSchema),
    defaultValues: {
      amountType: "open",
      amount: "",
      description: "",
      expiresInMinutes: "",
      products: [],
    },
  });

  const amountType = form.watch("amountType");

  const createQRCodeMutation = useMutation({
    mutationFn: async (data: CreateQRCodeFormData) => {
      // Prepare products metadata
      let description = data.description || "";
      if (data.products && data.products.length > 0) {
        const productsData = data.products.map(product => ({
          name: product.name,
          price: product.price ? parseFloat(product.price) : undefined,
          quantity: product.quantity ? parseInt(product.quantity, 10) : 1,
          imageUrl: product.uploadedImageUrl || product.imageUrl || undefined,
        })).filter(p => p.name);
        
        // Store products in description as JSON (temporary solution until metadata field is added)
        const productsJson = JSON.stringify({ products: productsData });
        description = description 
          ? `${description}\n__PRODUCTS__:${productsJson}` 
          : `__PRODUCTS__:${productsJson}`;
      }

      const response = await apiRequest("POST", "/api/qr-codes", {
        destination:data.settlementCurrency,
        solanaWallet:data.settlementCurrency==="USDC_SOLANA"?data.solanaWallet?.trim():undefined,
        amountType: data.amountType,
        amount: data.amountType === "fixed" ? data.amount : undefined,
        description: description || undefined,
        expiresInMinutes: data.expiresInMinutes ? parseInt(data.expiresInMinutes, 10) : undefined,
        isTest: testMode,
      });
      return await response.json();
    },
    onSuccess: (data: QRCodeData) => {
      toast({
        title: "QR Code Created",
        description: "Your QR code is ready to use.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/qr-codes"] });
      form.reset();
      setOpen(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create QR code",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: CreateQRCodeFormData) => {
    // Check if merchant has wallet address before creating QR code
    if (!recipient) {
      toast({
        title: "Wallet Address Required",
        description: "Please set your wallet address in Settings before creating QR codes.",
        variant: "destructive",
      });
      return;
    }
    createQRCodeMutation.mutate(data);
  };

  const getQRCodeURL = (qrCode: QRCodeData) => {
    const baseUrl = window.location.origin;
    // Use merchant wallet address for QR code URL
    const merchantWallet = recipient;
    if (!merchantWallet) {
      // Return a placeholder URL if wallet address is not set
      return `${baseUrl}/qr/invalid`;
    }
    if (qrCode.amountType === "fixed" && qrCode.amount) {
      return `${baseUrl}/qr/${merchantWallet}?id=${encodeURIComponent(qrCode.id)}&currency=${qrCode.destination==="EURC"?"EURC":"USDC"}&amount=${encodeURIComponent(qrCode.amount)}`;
    }
    return `${baseUrl}/qr/${merchantWallet}?id=${encodeURIComponent(qrCode.id)}&currency=${qrCode.destination==="EURC"?"EURC":"USDC"}`;
  };

  const downloadQRCode = async (qrCode: QRCodeData) => {
    try {
      const url = getQRCodeURL(qrCode);
      const colors = getQrColors(qrCode.id);
      const pngDataUrl = await generateBrandedQRCodePNG(url, {
        size: 512, // Higher resolution for download
        level: "H",
        fgColor: colors.fgColor,
        bgColor: colors.bgColor,
        logoUrl: logoUrl || null,
        qrCanvasId: `qr-${qrCode.id}`, // Try to use existing canvas
        isPremium,
      });
      
      const link = document.createElement("a");
      link.download = `qr-code-${qrCode.id}.png`;
      link.href = pngDataUrl;
      link.click();
      
      toast({
        title: "Downloaded",
        description: "QR code downloaded with branding",
      });
    } catch (error) {
      console.error("Download error:", error);
      toast({
        title: "Download failed",
        description: "Failed to generate QR code image",
        variant: "destructive",
      });
    }
  };

  const copyQRCodeURL = (qrCode: QRCodeData) => {
    const url = getQRCodeURL(qrCode);
    navigator.clipboard.writeText(url);
    toast({
      title: "Copied",
      description: "QR code URL copied to clipboard",
    });
  };

  const shareToX = (qrCode: QRCodeData) => {
    const url = getQRCodeURL(qrCode);
    const text = qrCode.description 
      ? `Pay ${qrCode.amountType === "fixed" && qrCode.amount ? `${qrCode.amount} ${qrCode.destination==="EURC"?"EURC":"USDC"} ` : ""}via Railor Pay: ${qrCode.description}`
      : `Pay ${qrCode.amountType === "fixed" && qrCode.amount ? `${qrCode.amount} ${qrCode.destination==="EURC"?"EURC":"USDC"} ` : ""}via Railor Pay`;
    const shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
    window.open(shareUrl, "_blank", "width=550,height=420");
  };

  const shareToFacebook = (qrCode: QRCodeData) => {
    const url = getQRCodeURL(qrCode);
    const shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
    window.open(shareUrl, "_blank", "width=550,height=420");
  };

  const shareToLinkedIn = (qrCode: QRCodeData) => {
    const url = getQRCodeURL(qrCode);
    const text = qrCode.description || "Pay via Railor Pay";
    const shareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}&summary=${encodeURIComponent(text)}`;
    window.open(shareUrl, "_blank", "width=550,height=420");
  };

  const shareToWhatsApp = (qrCode: QRCodeData) => {
    const url = getQRCodeURL(qrCode);
    const text = qrCode.description 
      ? `Pay ${qrCode.amountType === "fixed" && qrCode.amount ? `${qrCode.amount} ${qrCode.destination==="EURC"?"EURC":"USDC"} ` : ""}via Railor Pay: ${qrCode.description} - ${url}`
      : `Pay ${qrCode.amountType === "fixed" && qrCode.amount ? `${qrCode.amount} ${qrCode.destination==="EURC"?"EURC":"USDC"} ` : ""}via Railor Pay: ${url}`;
    const shareUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(shareUrl, "_blank");
  };

  const shareViaNative = async (qrCode: QRCodeData) => {
    const url = getQRCodeURL(qrCode);
    const text = qrCode.description 
      ? `Pay ${qrCode.amountType === "fixed" && qrCode.amount ? `${qrCode.amount} ${qrCode.destination==="EURC"?"EURC":"USDC"} ` : ""}via Railor Pay: ${qrCode.description}`
      : `Pay ${qrCode.amountType === "fixed" && qrCode.amount ? `${qrCode.amount} ${qrCode.destination==="EURC"?"EURC":"USDC"} ` : ""}via Railor Pay`;
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Railor Pay QR Code",
          text: text,
          url: url,
        });
        toast({
          title: "Shared",
          description: "QR code shared successfully",
        });
      } catch (error) {
        // User cancelled or error occurred
        if ((error as Error).name !== "AbortError") {
          toast({
            title: "Error",
            description: "Failed to share QR code",
            variant: "destructive",
          });
        }
      }
    } else {
      // Fallback to copy if native share is not available
      copyQRCodeURL(qrCode);
    }
  };

  useNew(() => setOpen(true));
  const settlement = form.watch("settlementCurrency");

  return <Page title="QR codes" actions={<Button onClick={() => setOpen(true)} disabled={!recipient}><Plus/>Create QR code</Button>}>
    {isLoading ? <Pane flush><RowsWait rows={5}/></Pane>
      : isError ? <Failed retry={() => void refetch()}>QR codes could not load.</Failed>
      : !filteredQRCodes.length ? <Pane flush><Blank icon={QrCode} title="Put a code on your counter" action={{ label: testMode ? "Create test QR code" : "Create QR code", onClick: () => setOpen(true) }}>Customers scan it with their phone and pay on the spot.</Blank></Pane>
      : <div className="stands">{filteredQRCodes.map((qrCode, i) => {
        const colors = getQrColors(qrCode.id), url = getQRCodeURL(qrCode);
        return <article key={qrCode.id} className="stand" style={{ "--i": i } as CSSProperties}>
          <div className="stand-face" style={{ background: colors.bgColor }}>
            {testMode && <span className="lamp" data-tone="wait">Test</span>}
            <BrandedQRCode id={`qr-${qrCode.id}`} value={url} size={432} level="H" fgColor={colors.fgColor} bgColor={colors.bgColor} logoUrl={logoUrl || null} showRailorPayBranding={false} isPremium={isPremium}/>
            <p><TokenLogo currency={coin(qrCode)}/>{qrCode.amountType === "fixed" && qrCode.amount ? `${money(qrCode.amount)} ${coin(qrCode)}` : "Any amount"}</p>
          </div>
          <div className="stand-body">
            <b>{wording(qrCode)}</b>
            <p>Created {new Date(qrCode.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}{qrCode.expiresAt && `, expires ${new Date(qrCode.expiresAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}`}</p>
          </div>
          {showColorPicker[qrCode.id] && <div className="swatches">
            Code<div>{fgColorPalette.map(color => <button type="button" key={color.value} aria-label={color.name} title={color.name} aria-pressed={colors.fgColor === color.value} style={{ backgroundColor: color.value }} onClick={() => setQrColorsForId(qrCode.id, { fgColor: color.value })}/>)}</div>
            Paper<div>{lightColorPalette.map(color => <button type="button" key={color.value} aria-label={color.name} title={color.name} aria-pressed={colors.bgColor === color.value} style={{ backgroundColor: color.value }} onClick={() => setQrColorsForId(qrCode.id, { bgColor: color.value })}/>)}</div>
          </div>}
          <div className="stand-acts">
            <Button variant="ghost" aria-label="Download QR code" title="Download" onClick={() => void downloadQRCode(qrCode)}><Download/></Button>
            <CopyButton text={url} label="Copy link" size="icon" variant="ghost"/>
            <Button variant="ghost" aria-label="Change colors" title="Colors" aria-expanded={!!showColorPicker[qrCode.id]} onClick={() => toggleColorPicker(qrCode.id)}><Palette/></Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="ghost" aria-label="Share QR code" title="Share"><Share2/></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild><a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink/>Open payment page</a></DropdownMenuItem>
                <DropdownMenuItem onClick={() => shareToX(qrCode)}><SiX/>Share on X</DropdownMenuItem>
                <DropdownMenuItem onClick={() => shareToFacebook(qrCode)}><SiFacebook/>Share on Facebook</DropdownMenuItem>
                <DropdownMenuItem onClick={() => shareToLinkedIn(qrCode)}><SiLinkedin/>Share on LinkedIn</DropdownMenuItem>
                <DropdownMenuItem onClick={() => shareToWhatsApp(qrCode)}><SiWhatsapp/>Share on WhatsApp</DropdownMenuItem>
                {typeof navigator.share === "function" && <DropdownMenuItem onClick={() => void shareViaNative(qrCode)}><Share2/>Share with another app</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </article>;
      })}</div>}

    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Create a QR code</DialogTitle>
          <DialogDescription>Set a price, or let customers enter an amount when they scan.</DialogDescription>
        </DialogHeader>
        {!recipient && <Alert variant="destructive"><AlertDescription>Add your wallet address in <Link href="/dashboard/settings" onClick={() => setOpen(false)} className="underline underline-offset-4">Settings</Link> before you create QR codes.</AlertDescription></Alert>}
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit, showProblems)} className="form">
            <FormField control={form.control} name="amountType" render={({ field }) => <fieldset>
              <legend>Payment amount</legend>
              <div className="tiles">{([["open", "Customer chooses", "They type the amount"], ["fixed", "Fixed price", "The same amount every time"]] as const).map(([value, title, note]) =>
                <button type="button" key={value} aria-pressed={field.value === value} onClick={() => field.onChange(value)}><span><b>{title}</b><small>{note}</small></span></button>)}</div>
            </fieldset>}/>
            {amountType === "fixed" && <FormField control={form.control} name="amount" render={({ field }) => <FormItem>
              <FormLabel>Amount</FormLabel>
              <FormControl><AmountInput {...field} currency={settlement?.split("_")[0]}/></FormControl>
              <FormMessage/>
            </FormItem>}/>}
            <SettlementPicker test={testMode} value={settlement} choose={choice => form.setValue("settlementCurrency", choice, { shouldValidate: true })} wallet={form.watch("solanaWallet")} setWallet={wallet => form.setValue("solanaWallet", wallet)} error={form.formState.errors.settlementCurrency?.message}/>
            <FormField control={form.control} name="description" render={({ field }) => <FormItem>
              <FormLabel>What is it for? (optional)</FormLabel>
              <FormControl><Input placeholder="Studio workshop" {...field}/></FormControl>
              <FormMessage/>
            </FormItem>}/>
            <details className="fold">
              <summary>Products and expiry</summary>
              <div className="form">
                <ProductLines/>
                <FormField control={form.control} name="expiresInMinutes" render={({ field }) => <FormItem>
                  <FormLabel>Expires after (minutes)</FormLabel>
                  <FormControl><NumberInput step={1} min="1" placeholder="60" {...field}/></FormControl>
                  <FormMessage/>
                  <p className="hint">Never expires when left empty.</p>
                </FormItem>}/>
              </div>
            </details>
            <div className="dlg-foot">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createQRCodeMutation.isPending}>{createQRCodeMutation.isPending ? "Creating…" : "Create QR code"}</Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  </Page>;
}
