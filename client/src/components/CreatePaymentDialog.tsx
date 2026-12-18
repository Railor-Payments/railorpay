import { SettlementPicker } from "@/components/SettlementPicker";
import { destinations, settlementFields, type Destination } from "@shared/settlement";
import { TokenLogo } from "@/components/TokenLogo";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Loader2, AlertCircle, Image as ImageIcon, X, Upload } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useTestMode } from "@/hooks/useTestMode";
import { apiRequest } from "@/lib/queryClient";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";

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

interface CreatePaymentDialogProps {
  merchantId?: string;
}

export function CreatePaymentDialog({ merchantId }: CreatePaymentDialogProps) {
  const [open, setOpen] = useState(false);
  const { toast } = useToast();
  const { testMode } = useTestMode();
  const queryClient = useQueryClient();
  const [productImagePreviews, setProductImagePreviews] = useState<Array<{ url?: string; uploadedUrl?: string }>>([]);
  const [uploadingImages, setUploadingImages] = useState<boolean[]>([]);
  const [productImageUploading, setProductImageUploading] = useState<Record<number, boolean>>({});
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

  const handleProductImageUpload = async (file: File, productIndex: number) => {
    setProductImageUploading((prev) => ({ ...prev, [productIndex]: true }));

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

      // Update form value
      const currentProducts = form.getValues("products") || [];
      const updatedProducts = [...currentProducts];
      if (!updatedProducts[productIndex]) {
        updatedProducts[productIndex] = { name: "" };
      }
      updatedProducts[productIndex].uploadedImageUrl = data.url;
      updatedProducts[productIndex].imageUrl = ""; // Clear URL if uploaded
      form.setValue("products", updatedProducts);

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
      setProductImageUploading((prev) => ({ ...prev, [productIndex]: false }));
    }
  };

  const addProduct = () => {
    const currentProducts = form.getValues("products") || [];
    form.setValue("products", [...currentProducts, { name: "" }]);
  };

  const removeProduct = (index: number) => {
    const currentProducts = form.getValues("products") || [];
    form.setValue("products", currentProducts.filter((_, i) => i !== index));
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
          if (process.env.NODE_ENV === 'development') {
            console.log('📦 Adding products to metadata:', validProducts);
          }
        } else if (process.env.NODE_ENV === 'development') {
          console.warn('⚠️ Products array provided but no valid products after filtering');
        }
      }

      // Add customer email opt-in flag to metadata (backend checks for sendPaymentEmail)
      if (data.customerEmail && sendCustomerEmail) {
        metadata.sendPaymentEmail = true;
        if (process.env.NODE_ENV === 'development') {
          console.log('📧 Customer email opt-in enabled, sendPaymentEmail=true');
        }
      }

      // Log final metadata before sending (only in dev)
      if (Object.keys(metadata).length > 0) {
        if (process.env.NODE_ENV === 'development') {
          console.log('📤 Sending metadata:', JSON.stringify(metadata, null, 2));
        }
      } else {
        if (process.env.NODE_ENV === 'development') {
          console.warn('⚠️ No metadata to send - products may not be included');
        }
      }

      // Prepare metadata string - always create if we have email opt-in
      const metadataString = Object.keys(metadata).length > 0 ? JSON.stringify(metadata) : undefined;

      // Debug log in development
      if (process.env.NODE_ENV === 'development' && metadataString) {
        const parsed = JSON.parse(metadataString);
        console.log('📤 [CreatePaymentDialog] Sending request with metadata keys:', Object.keys(parsed));
        if (parsed.products) {
          console.log('✅ [CreatePaymentDialog] Products being sent:', parsed.products);
        }
      }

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
      setProductImagePreviews([]);
      setProductImageUploading({});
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

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          className="gap-1.5 h-7 px-2 sm:px-3 text-xs font-medium"
          data-testid="button-create-payment"
          disabled={(!testMode && isCheckingVerification) || !isVerified}
        >
          <Plus className="w-3 h-3" />
          <span className="hidden sm:inline">Create Payment</span>
          <span className="sm:hidden">Create</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md rounded-lg max-h-[90vh] flex flex-col p-0" data-testid="dialog-create-payment">
        <div className="flex-shrink-0 px-6 pt-6">
          <DialogHeader className="pb-4">
            <DialogTitle className="text-lg">Create Payment Link</DialogTitle>
            <DialogDescription className="text-sm">
              Generate a payment link to share with your customer. They'll be redirected to a
              secure checkout page.
            </DialogDescription>
          </DialogHeader>
          {!isVerified && !isCheckingVerification && (
            <Alert variant="destructive" className="mb-4">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Verification Required</AlertTitle>
              <AlertDescription>
                You must own a Verified Merchant Badge to create payments. Please claim your badge in Settings first.
              </AlertDescription>
            </Alert>
          )}
        </div>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col flex-1 min-h-0">
            <div className="space-y-3.5 overflow-y-auto flex-1 min-h-0 px-6 pr-4">
              <div className="grid grid-cols-1 gap-4">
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
                          data-testid="input-amount"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div><SettlementPicker test={testMode} value={form.watch("settlementCurrency")} choose={choice=>form.setValue("settlementCurrency",choice,{shouldValidate:true})} wallet={form.watch("solanaWallet")} setWallet={wallet=>form.setValue("solanaWallet",wallet)} error={form.formState.errors.settlementCurrency?.message}/></div>
              </div>


              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description (optional)</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Premium subscription, Order #123, etc."
                        className="resize-none"
                        {...field}
                        data-testid="input-description"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Product Images Section */}
              <div className="space-y-3 pt-2 border-t">
                <div className="flex items-center gap-2">
                  <ImageIcon className="w-4 h-4" />
                  <Label className="text-sm font-medium">Product Images</Label>
                  <span className="text-muted-foreground text-xs font-normal">(optional, max 2)</span>
                </div>
                {[0, 1].map((index) => (
                  <div key={index} className="space-y-2 p-3 border rounded-lg">
                    <Label className="text-xs">Product {index + 1} Image</Label>
                    <div className="space-y-2">
                      {/* Image Preview */}
                      {(productImagePreviews[index]?.uploadedUrl || form.watch(`productImages.${index}.url`)) && (
                        <div className="relative w-full h-24 border rounded-lg overflow-hidden bg-muted">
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
                            className="absolute top-1 right-1 h-6 w-6 p-0"
                            onClick={() => removeProductImage(index)}
                          >
                            <X className="w-3 h-3" />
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
                              size="sm"
                              className="w-full h-8 text-xs"
                              disabled={uploadingImages[index]}
                              asChild
                            >
                              <span>
                                {uploadingImages[index] ? (
                                  <>
                                    <Loader2 className="w-3 h-3 mr-1.5 animate-spin" />
                                    Uploading...
                                  </>
                                ) : (
                                  <>
                                    <Upload className="w-3 h-3 mr-1.5" />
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
                                    placeholder="Or paste URL"
                                    className="h-8 text-xs"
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

              {/* Products Section */}
              <div className="space-y-3 pt-2 border-t">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="w-4 h-4" />
                    <Label className="text-sm font-medium">Products</Label>
                    <span className="text-muted-foreground text-xs font-normal">(optional)</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addProduct}
                    className="h-7 text-xs"
                  >
                    <Plus className="w-3 h-3 mr-1" />
                    Add Product
                  </Button>
                </div>
                {form.watch("products")?.map((product, index) => (
                  <div key={index} className="space-y-3 p-3 border rounded-lg bg-muted/30">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-medium">Product {index + 1}</Label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removeProduct(index)}
                        className="h-6 w-6 p-0"
                      >
                        <X className="w-3 h-3" />
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <FormField
                        control={form.control}
                        name={`products.${index}.name` as any}
                        render={({ field }) => (
                          <FormItem className="col-span-2">
                            <FormLabel className="text-xs">Product Name *</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="e.g., Coffee, T-shirt"
                                className="h-8 text-xs"
                                {...field}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name={`products.${index}.price` as any}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs">Price (optional)</FormLabel>
                            <FormControl>
                              <NumberInput
                                step={0.01}
                                min="0"
                                placeholder="0.00"
                                className="h-8 text-xs"
                                {...field}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name={`products.${index}.quantity` as any}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs">Quantity (optional)</FormLabel>
                            <FormControl>
                              <NumberInput
                                step={1}
                                min="1"
                                placeholder="1"
                                className="h-8 text-xs"
                                {...field}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    {/* Product Image */}
                    <div className="space-y-2">
                      <Label className="text-xs">Product Image (optional)</Label>
                      {/* Image Preview */}
                      {(form.watch(`products.${index}.uploadedImageUrl`) || form.watch(`products.${index}.imageUrl`)) && (
                        <div className="relative w-full h-24 border rounded-lg overflow-hidden bg-muted">
                          <img
                            src={form.watch(`products.${index}.uploadedImageUrl`) || form.watch(`products.${index}.imageUrl`) || ""}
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
                            className="absolute top-1 right-1 h-6 w-6 p-0"
                            onClick={() => {
                              const currentProducts = form.getValues("products") || [];
                              const updatedProducts = [...currentProducts];
                              if (updatedProducts[index]) {
                                updatedProducts[index].uploadedImageUrl = undefined;
                                updatedProducts[index].imageUrl = "";
                              }
                              form.setValue("products", updatedProducts);
                            }}
                          >
                            <X className="w-3 h-3" />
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
                                handleProductImageUpload(file, index);
                              }
                            }}
                            disabled={productImageUploading[index]}
                            className="hidden"
                            id={`product-${index}-image-upload`}
                          />
                          <Label
                            htmlFor={`product-${index}-image-upload`}
                            className="cursor-pointer"
                          >
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="w-full h-8 text-xs"
                              disabled={productImageUploading[index]}
                              asChild
                            >
                              <span>
                                {productImageUploading[index] ? (
                                  <>
                                    <Loader2 className="w-3 h-3 mr-1.5 animate-spin" />
                                    Uploading...
                                  </>
                                ) : (
                                  <>
                                    <Upload className="w-3 h-3 mr-1.5" />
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
                            name={`products.${index}.imageUrl` as any}
                            render={({ field }) => (
                              <FormItem>
                                <FormControl>
                                  <Input
                                    placeholder="Or paste URL"
                                    className="h-8 text-xs"
                                    {...field}
                                    value={field.value || ""}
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
                {(!form.watch("products") || form.watch("products")?.length === 0) && (
                  <p className="text-xs text-muted-foreground text-center py-2">
                    No products added. Click "Add Product" to add items to this payment.
                  </p>
                )}
              </div>

              <FormField
                control={form.control}
                name="customerEmail"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Customer Email (optional)</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        placeholder="customer@example.com"
                        {...field}
                        data-testid="input-customer-email"
                      />
                    </FormControl>
                    <FormMessage />
                    {/* Send Customer Email Checkbox - shown when email is entered */}
                    {field.value && field.value.trim() !== "" && (
                      <div className="flex items-start space-x-2 pt-2">
                        <Checkbox
                          id="sendCustomerEmail"
                          checked={sendCustomerEmail}
                          onCheckedChange={(checked) => setSendCustomerEmail(checked === true)}
                          data-testid="checkbox-send-customer-email"
                        />
                        <div className="grid gap-1 leading-none">
                          <label
                            htmlFor="sendCustomerEmail"
                            className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                          >
                            Send payment link to customer
                          </label>
                          <p className="text-xs text-muted-foreground">
                            Customer will receive an email with the payment link
                          </p>
                        </div>
                      </div>
                    )}
                  </FormItem>
                )}
              />

              <div className="space-y-2">
                <FormLabel>Expiry (optional)</FormLabel>
                <div className="flex items-center gap-2">
                  <FormField
                    control={form.control}
                    name="expiresInMinutes"
                    render={({ field }) => (
                      <FormItem className="flex-1">
                        <FormControl>
                          <NumberInput
                            step={1}
                            min="1"
                            placeholder="30"
                            {...field}
                            data-testid="input-expiry"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="expiryUnit"
                    render={({ field }) => (
                      <FormItem className="w-[120px]">
                        <FormControl>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <SelectTrigger data-testid="select-expiry-unit">
                              <SelectValue placeholder="Unit" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="minutes">minutes</SelectItem>
                              <SelectItem value="hours">hours</SelectItem>
                              <SelectItem value="days">days</SelectItem>
                              <SelectItem value="months">months</SelectItem>
                            </SelectContent>
                          </Select>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Leave empty to use default (30 minutes)
                </p>
              </div>

            </div>
            <div className="flex justify-end gap-2 pt-3 pb-6 px-6 border-t border-border flex-shrink-0 mt-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setOpen(false)}
                data-testid="button-cancel"
                className="h-8"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={createPaymentMutation.isPending || !isVerified || (!testMode && isCheckingVerification)}
                data-testid="button-submit-payment"
                className="h-8"
              >
                {createPaymentMutation.isPending && (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                )}
                Create Payment
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
