import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link } from "wouter";
import { ArrowUpRight, Fuel, ImagePlus, Palette, Plus, ShieldCheck, Store, Trash2, UserRound, Wallet } from "lucide-react";
import type { Merchant, MerchantProfile } from "@shared/schema";
import { CheckoutBrandEditor } from "@/components/CheckoutBrandEditor";
import { ReceivingWallet } from "@/components/ReceivingWallet";
import { Page } from "@/components/desk/Page";
import { CopyButton, CopyLine, Failed, Pane, RowsWait, Status } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

const tabs = [
  { id: "general", label: "Account", icon: UserRound },
  { id: "business", label: "Business", icon: Store },
  { id: "wallets", label: "Receiving wallets", icon: Wallet },
  { id: "verification", label: "Verification", icon: ShieldCheck },
  { id: "checkout-brand", label: "Checkout design", icon: Palette },
  { id: "gas", label: "Gas fees", icon: Fuel },
] as const;

function VerificationStatus() {
  const { data, isLoading } = useQuery<{ verified: boolean }>({ queryKey: ["/api/merchant/verification"] });
  if (isLoading) return <Pane flush><RowsWait rows={3}/></Pane>;
  return <section className="proof pane" data-on={!!data?.verified}>
    <div className="proof-art"><img src="/brand/scene/signal-off.webp" alt=""/>{data?.verified && <img src="/brand/scene/signal.webp" alt=""/>}</div>
    <div>
      <Status value={data?.verified ? "verified" : "pending"} label={data?.verified ? "Verified" : "Not verified yet"} tone={data?.verified ? "ok" : "wait"}/>
      <h2>{data?.verified ? "You can take live payments." : "Finish activation to take live payments."}</h2>
      <p>{data?.verified ? "Customers see a verified mark on your checkout." : "It takes about two minutes and needs no on-chain transaction."}</p>
      {!data?.verified && <Button asChild><Link href="/activate">Continue activation<ArrowUpRight/></Link></Button>}
    </div>
  </section>;
}

interface WalletAddress {
  id: string;
  walletAddress: string;
  paymentWalletAddress: string;
  createdAt: Date;
}

const merchantProfileSchema = z.object({
  businessName: z.string().min(2, "Business name must be at least 2 characters").max(50, "Business name must be at most 50 characters"),
});

type MerchantProfileFormData = z.infer<typeof merchantProfileSchema>;

export default function DashboardSettings() {
  const [changeRequestOpen, setChangeRequestOpen] = useState(false);
  const [requestedName, setRequestedName] = useState("");
  const [reason, setReason] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [hash, setHash] = useState(() => window.location.hash.slice(1));
  const tab = tabs.find(item => item.id === hash)?.id ?? "general";
  const [visitedBrand, setVisitedBrand] = useState(false);
  useEffect(() => {
    if (tab === "checkout-brand") setVisitedBrand(true);
  }, [tab]);
  useEffect(() => { document.querySelector(".settings > nav [aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" }); }, [tab]);
  const email = user?.email && !user.email.endsWith("@wallet.local") ? user.email : null;
  useEffect(() => {
    const sync = () => setHash(window.location.hash.slice(1));
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const { data: merchant, isLoading, isError, refetch } = useQuery<Merchant>({
    queryKey: ["/api/merchants"],
  });

  const { data: profile, isLoading: profileLoading } = useQuery<MerchantProfile | null>({
    queryKey: ["/api/merchant/profile"],
    enabled: !!merchant?.walletAddress,
  });

  const [walletAddress, setWalletAddress] = useState<string>("");

  // Fetch wallet addresses
  const { data: walletAddresses = [], refetch: refetchWallets } = useQuery<WalletAddress[]>({
    queryKey: ["/api/business/wallet-addresses"],
    enabled: !!merchant?.walletAddress && tab === "wallets",
  });

  const form = useForm<MerchantProfileFormData>({
    resolver: zodResolver(merchantProfileSchema),
    defaultValues: {
      businessName: "",
    },
  });

  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Update form when profile loads
  useEffect(() => {
    if (profile) {
      form.reset({
        businessName: profile.businessName,
      });
      setLogoPreview(profile.logoUrl || null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  const requestNameChangeMutation = useMutation({
    mutationFn: async (data: { requestedName: string; reason?: string }) => {
      return await apiRequest("POST", "/api/merchant/profile/request-name-change", {
        requestedName: data.requestedName,
        reason: data.reason,
      });
    },
    onSuccess: () => {
      toast({
        title: "Change Request Submitted",
        description: "Your business name change request has been submitted and will be reviewed by an administrator.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to submit change request",
        variant: "destructive",
      });
    },
  });

  const uploadLogoMutation = useMutation({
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
          // If response is not JSON, try to get text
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
      setLogoPreview(data.logoUrl);
      queryClient.invalidateQueries({ queryKey: ["/api/merchant/profile"] });
      toast({
        title: "Logo uploaded",
        description: "Your profile picture has been updated successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Upload failed",
        description: error.message || "Failed to upload image",
        variant: "destructive",
      });
    },
  });

  const removeLogoMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest("POST", "/api/merchant/profile", {
        logoUrl: "",
      });
    },
    onSuccess: () => {
      setLogoPreview(null);
      queryClient.invalidateQueries({ queryKey: ["/api/merchant/profile"] });
      toast({
        title: "Logo removed",
        description: "Your profile picture has been removed.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to remove logo",
        variant: "destructive",
      });
    },
  });

  const saveProfileMutation = useMutation({
    mutationFn: async (data: MerchantProfileFormData) => {
      // Only allow saving if businessName is not already set (first time setup)
      if (profile?.businessName && data.businessName !== profile.businessName) {
        throw new Error("Business name cannot be changed directly. Please use 'Request Change' button.");
      }
      return await apiRequest("POST", "/api/merchant/profile", {
        businessName: data.businessName,
      });
    },
    onSuccess: () => {
      toast({
        title: "Profile updated",
        description: "Your merchant profile has been saved successfully.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/merchant/profile"] });
      // Invalidate verification status since it depends on businessName
      queryClient.invalidateQueries({ queryKey: ["/api/merchant/verification"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to save profile",
        variant: "destructive",
      });
    },
  });

  const updateGasSponsorshipMutation = useMutation({
    mutationFn: async (defaultGasSponsorship: boolean) => {
      return await apiRequest("POST", "/api/merchant/profile", {
        ...(profile?.businessName && { businessName: profile.businessName }),
        ...(profile?.logoUrl && { logoUrl: profile.logoUrl }),
        defaultGasSponsorship,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/merchant/profile"] });
      toast({
        title: "Gas sponsorship preference saved",
        description: "Your preference has been saved successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to save gas sponsorship preference",
        variant: "destructive",
      });
    },
  });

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
      queryClient.invalidateQueries({ queryKey: ["/api/merchants"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to remove wallet address",
        variant: "destructive",
      });
    },
  });

  // Set primary wallet address mutation
  const setPrimaryWalletMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("POST", `/api/business/wallet-addresses/${id}/set-primary`);
    },
    onSuccess: () => {
      toast({
        title: "Primary wallet updated",
        description: "The selected wallet address is now set as your primary payment wallet.",
      });
      refetchWallets();
      queryClient.invalidateQueries({ queryKey: ["/api/merchants"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to set primary wallet address",
        variant: "destructive",
      });
    },
  });

  const handleAddWallet = () => {
    if (!walletAddress || !/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
      toast({
        title: "Invalid wallet address",
        description: "Please enter a valid wallet address (0x followed by 40 hexadecimal characters)",
        variant: "destructive",
      });
      return;
    }
    addWalletMutation.mutate(walletAddress);
  };

  const uploading = uploadLogoMutation.isPending;
  const closeRequest = () => { setChangeRequestOpen(false); setRequestedName(""); setReason(""); };
  const requestName = () => {
    if (!requestedName.trim() || requestedName.trim() === profile?.businessName) {
      toast({ title: "Invalid name", description: "Please enter a different business name", variant: "destructive" });
      return;
    }
    requestNameChangeMutation.mutate({ requestedName: requestedName.trim(), reason: reason.trim() || undefined }, { onSuccess: closeRequest });
  };

  return <Page title="Settings">
    <div className="settings">
      <nav aria-label="Settings">
        {tabs.map(({ id, label, icon: Icon }) => <a key={id} href={"#" + id} aria-current={tab === id ? "page" : undefined}><Icon/>{label}</a>)}
      </nav>
      <div className="settings-in">
        {isLoading ? <Pane flush><RowsWait/></Pane> : isError ? <Pane flush><Failed retry={() => void refetch()}>Settings could not load.</Failed></Pane> : <>
          {tab === "general" && <Pane title="Account" flush><div className="rows">
            <div className="row"><div><b>Sign-in</b><p>{email ? email.replace(/^(.).*@/, "$1•••@") : "Wallet sign-in"}</p></div></div>
            <div className="row"><div><b>Receiving wallet</b><p>{merchant?.walletAddress ? <code>{merchant.walletAddress.slice(0, 8)}…{merchant.walletAddress.slice(-6)}</code> : "No wallet linked"}</p></div><a className="pane-link" href="#wallets">{merchant?.walletAddress ? "Manage" : "Set up"}</a></div>
            <div className="row"><div><b>Verification</b><p>Whether you can take live payments</p></div><a className="pane-link" href="#verification">View</a></div>
            <div className="row"><div><b>API access</b><p>Keys for your server and website</p></div><Link className="pane-link" href="/developers/api-keys">Manage</Link></div>
          </div></Pane>}

          {!merchant?.walletAddress && ["wallets", "business", "gas"].includes(tab) && <ReceivingWallet/>}

          {merchant?.walletAddress && tab === "business" && <Pane title="Business" note={!profile && !profileLoading ? "Add your name to start accepting payments." : "Customers see this on invoices and payment pages."}>
            <Form {...form}><form onSubmit={form.handleSubmit(data => saveProfileMutation.mutate(data))} className="form">
              <div className="logo-pick">
                <input ref={fileInputRef} id="logo-file" type="file" accept="image/*" className="sr-only" disabled={uploading} onChange={event => {
                  const file = event.target.files?.[0];
                  if (file) uploadLogoMutation.mutate(file, { onSettled: () => { if (fileInputRef.current) fileInputRef.current.value = ""; } });
                }}/>
                <label htmlFor="logo-file" data-busy={uploading}>{logoPreview ? <img src={logoPreview} alt="Your logo" onError={() => setLogoPreview(null)}/> : <ImagePlus/>}<span className="sr-only">{logoPreview ? "Change logo" : "Upload logo"}</span></label>
                <div><b>Logo</b><p className="hint">PNG, JPG, SVG or WebP, up to 5 MB</p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={uploading}>{uploading ? "Uploading…" : logoPreview ? "Change" : "Upload"}</Button>
                    {logoPreview && <Button type="button" size="sm" variant="ghost" onClick={() => removeLogoMutation.mutate()} disabled={removeLogoMutation.isPending}>{removeLogoMutation.isPending ? "Removing…" : "Remove"}</Button>}
                  </div>
                </div>
              </div>
              <FormField control={form.control} name="businessName" render={({ field }) => <FormItem>
                <FormLabel>Business or shop name</FormLabel>
                {profile?.businessName ? <div className="name-lock">
                  <Input value={profile.businessName} readOnly aria-label="Business or shop name"/>
                  <Dialog open={changeRequestOpen} onOpenChange={open => open ? setChangeRequestOpen(true) : closeRequest()}>
                    <DialogTrigger asChild><Button type="button" variant="outline">Request change</Button></DialogTrigger>
                    <DialogContent className="sm:max-w-md">
                      <DialogHeader><DialogTitle>Change your business name</DialogTitle><DialogDescription>We review each request and tell you when it is done.</DialogDescription></DialogHeader>
                      <div className="form">
                        <label className="grid gap-2 text-[.9375rem] font-medium">Now<Input value={profile.businessName} readOnly/></label>
                        <label className="grid gap-2 text-[.9375rem] font-medium">New name<Input value={requestedName} onChange={event => setRequestedName(event.target.value)} placeholder="Your new business name"/></label>
                        <label className="grid gap-2 text-[.9375rem] font-medium">Reason (optional)<Textarea value={reason} onChange={event => setReason(event.target.value)} rows={3}/></label>
                        <div className="dlg-foot">
                          <Button type="button" variant="outline" onClick={closeRequest}>Cancel</Button>
                          <Button type="button" onClick={requestName} disabled={requestNameChangeMutation.isPending}>{requestNameChangeMutation.isPending ? "Sending…" : "Send request"}</Button>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div> : <FormControl><Input {...field} placeholder="Your business name"/></FormControl>}
                {profile?.businessName && <FormDescription>We check name changes by hand.</FormDescription>}
                <FormMessage/>
              </FormItem>}/>
              <div><Button type="submit" disabled={saveProfileMutation.isPending}>{saveProfileMutation.isPending ? "Saving…" : "Save"}</Button></div>
            </form></Form>
          </Pane>}

          {(visitedBrand || tab === "checkout-brand") && <div className="contents" style={tab === "checkout-brand" ? undefined : { display: "none" }}><CheckoutBrandEditor name={profile?.businessName} logo={profile?.logoUrl}/></div>}

          {merchant?.walletAddress && tab === "wallets" && <>
            <Pane title="Main wallet" note="Payments arrive here, and you can sign in with it."><CopyLine text={merchant.walletAddress} label="Copy address"/></Pane>
            <Pane title="Payment wallets" note="Up to two addresses. Only the main one can sign in." flush>
              {walletAddresses.length > 0 && <div className="rows">{walletAddresses.map(wallet => {
                const isPrimary = merchant.walletAddress?.toLowerCase() === wallet.paymentWalletAddress.toLowerCase();
                return <div key={wallet.id} className="row">
                  <div><code className="text-[var(--text)]">{wallet.paymentWalletAddress}</code></div>
                  {isPrimary ? <Status value="primary" label="Main" tone="ok"/> : <Button variant="outline" size="sm" onClick={() => setPrimaryWalletMutation.mutate(wallet.id)} disabled={setPrimaryWalletMutation.isPending}>Make main</Button>}
                  <CopyButton text={wallet.paymentWalletAddress} label="Copy address" size="icon" variant="ghost"/>
                  {!isPrimary && <button type="button" className="desk-icon" aria-label="Remove this wallet" onClick={() => deleteWalletMutation.mutate(wallet.id)} disabled={deleteWalletMutation.isPending}><Trash2/></button>}
                </div>;
              })}</div>}
              {walletAddresses.length < 2 ? <form className="add-line" onSubmit={event => { event.preventDefault(); handleAddWallet(); }}>
                <Input className="font-mono" aria-label="New wallet address" placeholder="0x…" autoComplete="off" value={walletAddress} onChange={event => setWalletAddress(event.target.value)}/>
                <Button type="submit" variant="outline" disabled={addWalletMutation.isPending || !walletAddress}><Plus/>{addWalletMutation.isPending ? "Adding…" : "Add wallet"}</Button>
              </form> : <p className="hint px-5 py-4">You have added the most wallets allowed. Remove one to add another.</p>}
            </Pane>
          </>}

          {merchant?.walletAddress && tab === "gas" && <Pane title="Gas fees">
            <label className="switch-line"><span><b>Pay gas for my customers</b><small>Uses EIP-7702 where the network and wallet support it. Otherwise the customer still pays gas.</small></span>
              <Switch checked={profile?.defaultGasSponsorship ?? false} onCheckedChange={checked => updateGasSponsorshipMutation.mutate(checked)} disabled={updateGasSponsorshipMutation.isPending}/></label>
          </Pane>}

          {tab === "verification" && <VerificationStatus/>}
        </>}
      </div>
    </div>
  </Page>;
}
