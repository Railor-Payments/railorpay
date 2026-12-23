import { useState, useEffect, useRef, type FormEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { Building2, Check, HeartHandshake, ImagePlus, Trash2, User, X } from "lucide-react";
import confetti from "canvas-confetti";
import { Facts, Failed } from "@/components/desk/parts";
import { PageLoad } from "@/components/rail/Track";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { COUNTRIES } from "@/lib/countries";
import { apiRequest } from "@/lib/queryClient";
import "@/styles/desk.css";
import "@/styles/start.css";

type BusinessType = "unregistered" | "registered" | "nonprofit";

// Business category options
const BUSINESS_CATEGORIES = [
  "IT Consulting",
  "Crypto",
  "Product",
  "E-commerce",
  "SaaS",
  "Finance",
  "Healthcare",
  "Education",
  "Real Estate",
  "Marketing",
  "Legal Services",
  "Food & Beverage",
  "Retail",
  "Entertainment",
  "Travel & Hospitality",
  "Other",
];

interface ActivationStatus {
  activated: boolean;
  activatedAt: string | null;
  country: string | null;
  businessType: string | null;
  walletAddressesCount: number;
  hasRequiredFields: boolean;
  hasWalletAddresses: boolean;
}

interface WalletAddress {
  id: string;
  walletAddress: string;
  paymentWalletAddress: string;
  createdAt: string;
}

type Step = "location" | "type" | "details" | "wallets" | "review";

const steps: { id: Step; label: string; title: string; note?: string }[] = [
  { id: "location", label: "Location", title: "Where is your business?" },
  { id: "type", label: "Type", title: "What kind of business is it?" },
  { id: "details", label: "Details", title: "Tell us about it", note: "Customers see the name and photo at checkout." },
  { id: "wallets", label: "Wallet", title: "Where should payments go?", note: "Add up to two addresses. Only your main wallet can sign in." },
  { id: "review", label: "Review", title: "Check everything" },
];

const businessTypes: { id: BusinessType; name: string; note: string; icon: typeof User }[] = [
  { id: "unregistered", name: "Unregistered business", note: "One owner, not registered with the government", icon: User },
  { id: "registered", name: "Registered business", note: "LLC, partnership or corporation", icon: Building2 },
  { id: "nonprofit", name: "Nonprofit organization", note: "Tax-exempt, with 501(c)(3) status", icon: HeartHandshake },
];

export default function ActivateBusiness() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { merchant } = useAuth();
  const [currentStep, setCurrentStep] = useState<Step>("location");
  const [country, setCountry] = useState<string>("");
  const [addressLine1, setAddressLine1] = useState<string>("");
  const [addressLine2, setAddressLine2] = useState<string>("");
  const [city, setCity] = useState<string>("");
  const [state, setState] = useState<string>("");
  const [postalCode, setPostalCode] = useState<string>("");
  const [businessType, setBusinessType] = useState<BusinessType | "">("");
  const [businessName, setBusinessName] = useState<string>("");
  const [businessEmail, setBusinessEmail] = useState<string>("");
  const [businessCategory, setBusinessCategory] = useState<string>("");
  const [businessProfilePhoto, setBusinessProfilePhoto] = useState<File | null>(null);
  const [profilePhotoPreview, setProfilePhotoPreview] = useState<string | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [walletAddress, setWalletAddress] = useState<string>("");
  const hasAutoAddedWallet = useRef(false);

  // Fetch activation status
  const { data: activationStatus, isLoading: statusLoading } = useQuery<ActivationStatus>({
    queryKey: ["/api/business/activation-status"],
    staleTime: 5 * 60 * 1000, // 5 minutes - doesn't change often
    gcTime: 15 * 60 * 1000, // 15 minutes cache
    refetchOnWindowFocus: false,
  });

  // Fetch wallet addresses
  const { data: walletAddresses = [], refetch: refetchWallets } = useQuery<WalletAddress[]>({
    queryKey: ["/api/business/wallet-addresses"],
    staleTime: 2 * 60 * 1000, // 2 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes cache
    refetchOnWindowFocus: false,
  });

  // Initialize form with existing data
  useEffect(() => {
    if (activationStatus) {
      if (activationStatus.country) setCountry(activationStatus.country);
      if (activationStatus.businessType) setBusinessType(activationStatus.businessType as BusinessType);

      // If already activated, redirect to dashboard
      if (activationStatus.activated) {
        setLocation("/dashboard");
      }
    }
  }, [activationStatus, setLocation]);

  // Fetch existing profile data for business details
  const { data: existingProfile } = useQuery<{
    businessName?: string;
    logoUrl?: string;
    addressLine1?: string;
    addressLine2?: string;
    city?: string;
    state?: string;
    postalCode?: string;
  }>({
    queryKey: ["/api/merchant/profile"],
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 15 * 60 * 1000, // 15 minutes cache
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (existingProfile) {
      if (existingProfile.businessName) setBusinessName(existingProfile.businessName);
      if (existingProfile.logoUrl) {
        setUploadedPhotoUrl(existingProfile.logoUrl);
        setProfilePhotoPreview(existingProfile.logoUrl);
      }
      if (existingProfile.addressLine1) setAddressLine1(existingProfile.addressLine1);
      if (existingProfile.addressLine2) setAddressLine2(existingProfile.addressLine2);
      if (existingProfile.city) setCity(existingProfile.city);
      if (existingProfile.state) setState(existingProfile.state);
      if (existingProfile.postalCode) setPostalCode(existingProfile.postalCode);
    }
  }, [existingProfile]);

  // Add wallet address mutation
  const addWalletMutation = useMutation({
    mutationFn: async (address: string) => {
      return await apiRequest("POST", "/api/business/wallet-addresses", {
        paymentWalletAddress: address,
      });
    },
    onSuccess: () => {
      toast({
        title: "Wallet address added",
        description: "Wallet address has been added successfully.",
      });
      setWalletAddress("");
      refetchWallets();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add wallet address",
        variant: "destructive",
      });
    },
  });

  // Auto-add connected wallet address when reaching wallets step
  useEffect(() => {
    if (
      currentStep === "wallets" &&
      merchant?.walletAddress &&
      !hasAutoAddedWallet.current &&
      !addWalletMutation.isPending
    ) {
      const connectedWallet = merchant.walletAddress.toLowerCase();
      // Check if the connected wallet is already in the list
      const isAlreadyAdded = walletAddresses.some(
        (w) => w.paymentWalletAddress.toLowerCase() === connectedWallet
      );

      // Auto-add if not already in list and we have no wallets yet
      if (!isAlreadyAdded && walletAddresses.length === 0) {
        hasAutoAddedWallet.current = true;
        addWalletMutation.mutate(connectedWallet);
      } else if (isAlreadyAdded) {
        // Mark as added if it's already in the list (e.g., user navigated back and forth)
        hasAutoAddedWallet.current = true;
      }
    }
  }, [currentStep, merchant?.walletAddress, walletAddresses, addWalletMutation]);

  // Delete wallet address mutation
  const deleteWalletMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("DELETE", `/api/business/wallet-addresses/${id}`);
    },
    onSuccess: () => {
      toast({
        title: "Wallet address removed",
        description: "Wallet address has been removed successfully.",
      });
      refetchWallets();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to remove wallet address",
        variant: "destructive",
      });
    },
  });

  // Upload business profile photo mutation
  const uploadPhotoMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("logo", file);
      const response = await fetch("/api/merchant/profile/upload", {
        method: "POST",
        body: formData,
        credentials: "include",
      });

      if (!response.ok) {
        let errorMessage = "Failed to upload image";
        try {
          const error = await response.json();
          errorMessage = error.error || errorMessage;
        } catch (e) {
          const text = await response.text();
          errorMessage = text || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        return await response.json();
      } else {
        throw new Error("Invalid response format from server");
      }
    },
    onSuccess: (data) => {
      setUploadedPhotoUrl(data.logoUrl);
      setProfilePhotoPreview(data.logoUrl);
      toast({
        title: "Photo uploaded",
        description: "Business profile photo uploaded successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Upload failed",
        description: error.message || "Failed to upload photo",
        variant: "destructive",
      });
    },
  });

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
      if (!allowedTypes.includes(file.type)) {
        toast({
          title: "Invalid file type",
          description: "Please upload an image file (JPEG, PNG, GIF, or WebP)",
          variant: "destructive",
        });
        return;
      }

      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        toast({
          title: "File too large",
          description: "Please upload an image smaller than 5MB",
          variant: "destructive",
        });
        return;
      }

      setBusinessProfilePhoto(file);

      // Create preview
      const reader = new FileReader();
      reader.onloadend = () => {
        setProfilePhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);

      // Upload immediately
      setIsUploadingPhoto(true);
      uploadPhotoMutation.mutate(file, {
        onSettled: () => {
          setIsUploadingPhoto(false);
        },
      });
    }
  };

  // A short burst of squares, skipped for people who ask for less motion.
  const celebrate = () => {
    void confetti({ particleCount: 90, spread: 100, startVelocity: 38, ticks: 140, shapes: ["square"], colors: ["#eaf3fb", "#a9cbea", "#4a8fd4", "#ffb07c", "#2fd47d"], origin: { x: .5, y: .55 }, disableForReducedMotion: true });
  };

  // Activate business mutation
  const activateMutation = useMutation({
    mutationFn: async () => {
      const payload: any = {
        country,
        businessType,
        businessName,
        businessEmail,
        businessCategory,
        addressLine1: addressLine1.trim() || undefined,
        addressLine2: addressLine2.trim() || undefined,
        city: city.trim() || undefined,
        state: state.trim() || undefined,
        postalCode: postalCode.trim() || undefined,
      };
      
      // Only include logoUrl if it exists
      if (uploadedPhotoUrl) {
        payload.logoUrl = uploadedPhotoUrl;
      }
      
      return await apiRequest("POST", "/api/business/activate", payload);
    },
    onSuccess: () => {
      celebrate();

      toast({
        title: "Business activated",
        description: "Your business has been activated successfully. You can now use live mode.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/business/activation-status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/merchant/profile"] });
      setLocation("/dashboard");
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to activate business",
        variant: "destructive",
      });
    },
  });

  const handleAddWallet = () => {
    if (!walletAddress || !/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
      toast({
        title: "Invalid address",
        description: "Please enter a valid wallet address (0x followed by 40 hexadecimal characters)",
        variant: "destructive",
      });
      return;
    }
    addWalletMutation.mutate(walletAddress);
  };

  const handleNext = () => {
    if (currentStep === "location") {
      if (!country) {
        toast({
          title: "Country required",
          description: "Please select a country",
          variant: "destructive",
        });
        return;
      }
      setCurrentStep("type");
    } else if (currentStep === "type") {
      if (!businessType) {
        toast({
          title: "Business type required",
          description: "Please select a business type",
          variant: "destructive",
        });
        return;
      }
      setCurrentStep("details");
    } else if (currentStep === "details") {
      if (!businessName.trim()) {
        toast({
          title: "Business name required",
          description: "Please enter your business name",
          variant: "destructive",
        });
        return;
      }
      if (!businessEmail.trim()) {
        toast({
          title: "Business email required",
          description: "Please enter your business email",
          variant: "destructive",
        });
        return;
      }
      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(businessEmail)) {
        toast({
          title: "Invalid email",
          description: "Please enter a valid email address",
          variant: "destructive",
        });
        return;
      }
      if (!businessCategory) {
        toast({
          title: "Business category required",
          description: "Please select a business category",
          variant: "destructive",
        });
        return;
      }
      // Business profile photo is optional
      setCurrentStep("wallets");
    } else if (currentStep === "wallets") {
      if (walletAddresses.length === 0) {
        toast({
          title: "Wallet address required",
          description: "Please add at least one wallet address",
          variant: "destructive",
        });
        return;
      }
      setCurrentStep("review");
    }
  };

  const handleBack = () => {
    if (currentStep === "location") {
      // If on first step, go back to dashboard
      setLocation("/dashboard");
    } else if (currentStep === "type") {
      setCurrentStep("location");
    } else if (currentStep === "details") {
      setCurrentStep("type");
    } else if (currentStep === "wallets") {
      setCurrentStep("details");
    } else if (currentStep === "review") {
      setCurrentStep("wallets");
    }
  };

  const handleActivate = () => {
    if (!country || !businessType || !businessName || !businessEmail || !businessCategory || walletAddresses.length === 0) {
      toast({
        title: "Missing information",
        description: "Please complete all required fields",
        variant: "destructive",
      });
      return;
    }
    activateMutation.mutate();
  };

  const place = steps.findIndex(step => step.id === currentStep), now = steps[place]!;
  const next = (event: FormEvent) => { event.preventDefault(); currentStep === "review" ? handleActivate() : handleNext(); };
  const heading = useRef<HTMLHeadingElement>(null), shown = useRef(currentStep);
  useEffect(() => { if (shown.current !== currentStep) { shown.current = currentStep; window.scrollTo(0, 0); heading.current?.focus({ preventScroll: true }); } }, [currentStep]);

  if (statusLoading) return <PageLoad/>;
  const address = [addressLine1, addressLine2, [city, state, postalCode].filter(Boolean).join(", ")].filter(Boolean);

  return <div className="start">
    <aside className="start-side">
      <img src="/brand/scene/line.webp" alt="" width="2200" height="1238"/>
      <Link href="/dashboard" className="start-logo" aria-label="Railor Pay overview"><img src="/brand/railor-pay-light.svg" alt="" width="136" height="33"/></Link>
      <div>
        <h1>Go live.</h1>
        <p>Five short steps, then you can take real payments.</p>
      </div>
      <ol>{steps.map((step, i) => <li key={step.id} data-state={i < place ? "done" : i === place ? "now" : "next"}>
        <button type="button" disabled={i >= place} aria-current={i === place ? "step" : undefined} onClick={() => setCurrentStep(step.id)}><i>{i < place && <Check/>}</i>{step.label}</button>
      </li>)}</ol>
    </aside>
    <main>
      <Link href="/dashboard" className="desk-icon start-close" aria-label="Close and go to the dashboard"><X/></Link>
      <form className="start-form" onSubmit={next} noValidate key={currentStep}>
        <header><h2 ref={heading} tabIndex={-1}>{now.title}</h2>{now.note && <p>{now.note}</p>}</header>

        {currentStep === "location" && <div className="form">
          <div className="grid gap-2"><span className="label" id="country-label">Country</span>
            <Combobox options={COUNTRIES.map(c => ({ value: c.name, label: c.name, flag: c.flag }))} value={country} onValueChange={setCountry} placeholder="Choose a country" searchPlaceholder="Search countries" emptyMessage="No country found." className="h-14 text-base" aria-labelledby="country-label"/></div>
          <details className="fold" open={!!addressLine1 || undefined}>
            <summary>Add a business address (optional)</summary>
            <div className="form">
              <p className="hint">Shown to customers at checkout.</p>
              <label className="label">Street address<Input id="address-line1" autoComplete="address-line1" value={addressLine1} onChange={e => setAddressLine1(e.target.value)}/></label>
              <label className="label">Apartment or suite<Input id="address-line2" autoComplete="address-line2" value={addressLine2} onChange={e => setAddressLine2(e.target.value)}/></label>
              <div className="form-pair">
                <label className="label">City<Input id="city" autoComplete="address-level2" value={city} onChange={e => setCity(e.target.value)}/></label>
                <label className="label">State or province<Input id="state" autoComplete="address-level1" value={state} onChange={e => setState(e.target.value)}/></label>
              </div>
              <label className="label">Postal code<Input id="postal-code" autoComplete="postal-code" value={postalCode} onChange={e => setPostalCode(e.target.value)}/></label>
            </div>
          </details>
        </div>}

        {currentStep === "type" && <div className="start-types" role="group" aria-label="Business type">{businessTypes.map(({ id, name, note, icon: Icon }) =>
          <button type="button" key={id} aria-pressed={businessType === id} onClick={() => setBusinessType(id)}><Icon/><span><b>{name}</b><small>{note}</small></span></button>)}</div>}

        {currentStep === "details" && <div className="form">
          <label className="label">Business name<Input id="business-name" autoComplete="organization" value={businessName} onChange={e => setBusinessName(e.target.value)} required/></label>
          <label className="label">Business email<Input id="business-email" type="email" autoComplete="email" value={businessEmail} onChange={e => setBusinessEmail(e.target.value)} required/><span className="hint">For important messages from us. Gmail or Outlook is fine.</span></label>
          <fieldset><legend>What do you sell?</legend>
            <div className="chips flex-wrap" role="group" aria-label="Business category">{BUSINESS_CATEGORIES.map(category => <button type="button" key={category} aria-pressed={businessCategory === category} onClick={() => setBusinessCategory(category)}>{category}</button>)}</div>
          </fieldset>
          <div className="logo-pick">
            <input ref={fileInputRef} id="business-photo" type="file" className="sr-only" accept="image/jpeg,image/jpg,image/png,image/gif,image/webp" onChange={handlePhotoChange} disabled={isUploadingPhoto}/>
            <label htmlFor="business-photo" data-busy={isUploadingPhoto}>{profilePhotoPreview ? <img src={profilePhotoPreview} alt="Your business photo"/> : <ImagePlus/>}<span className="sr-only">Upload a photo</span></label>
            <div><b>Logo or photo</b><p className="hint">Optional. JPEG, PNG, GIF or WebP, up to 5 MB.</p>
              <div><Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={isUploadingPhoto}>{isUploadingPhoto ? "Uploading…" : profilePhotoPreview ? "Change" : "Upload"}</Button></div></div>
          </div>
        </div>}

        {currentStep === "wallets" && <div className="form">
          {walletAddresses.length > 0 && <div className="rows start-wallets">{walletAddresses.map(wallet => <div key={wallet.id} className="row">
            <code>{wallet.paymentWalletAddress}</code>
            <button type="button" className="desk-icon" aria-label={`Remove ${wallet.paymentWalletAddress}`} onClick={() => deleteWalletMutation.mutate(wallet.id)} disabled={deleteWalletMutation.isPending}><Trash2/></button>
          </div>)}</div>}
          {walletAddresses.length < 2 ? <div className="grid gap-2"><label className="label" htmlFor="wallet-address">{walletAddresses.length ? "Second wallet (optional)" : "Wallet address"}</label>
            <div className="name-lock">
              <Input id="wallet-address" placeholder="0x…" className="font-mono" value={walletAddress} onChange={e => setWalletAddress(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && walletAddress) { e.preventDefault(); handleAddWallet(); } }}/>
              <Button type="button" variant="outline" className="h-12" onClick={handleAddWallet} disabled={addWalletMutation.isPending || !walletAddress}>{addWalletMutation.isPending ? "Adding…" : "Add"}</Button>
            </div></div>
            : <p className="hint">You have added both. Remove one to use another.</p>}
        </div>}

        {currentStep === "review" && <Facts items={[
          { label: "Name", value: <span className="flex items-center gap-3">{uploadedPhotoUrl && <img src={uploadedPhotoUrl} alt="" className="h-9 w-9 object-contain bg-white"/>}{businessName}</span> },
          { label: "Email", value: businessEmail },
          { label: "Type", value: businessTypes.find(type => type.id === businessType)?.name },
          { label: "Category", value: businessCategory },
          { label: "Country", value: country },
          address.length > 0 && { label: "Address", value: address.map(line => <span key={line} className="block">{line}</span>) },
          { label: walletAddresses.length === 1 ? "Wallet" : "Wallets", wide: true, value: walletAddresses.map(wallet => <code key={wallet.id} className="block">{wallet.paymentWalletAddress}</code>) },
        ]}/>}
        {activateMutation.isError && currentStep === "review" && <Failed>{activateMutation.error.message || "Could not activate. Please try again."}</Failed>}

        <footer>
          <Button type="button" variant="outline" onClick={handleBack}>Back</Button>
          <Button type="submit" disabled={activateMutation.isPending}>{currentStep !== "review" ? "Continue" : activateMutation.isPending ? "Activating…" : "Activate business"}</Button>
        </footer>
      </form>
    </main>
  </div>;
}
