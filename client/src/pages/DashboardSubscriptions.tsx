import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Plus, Repeat, Calendar, Mail, DollarSign, X, ChevronDown, ChevronUp, Pause, Play, Copy, Check, ExternalLink } from "lucide-react";
import { StatusIndicator } from "@/components/StatusIndicator";
import { TestModeToggle } from "@/components/TestModeToggle";
import { useMerchantPremium } from "@/hooks/useMerchantPremium";
import { useAdmin } from "@/hooks/useAdmin";
import { Checkbox } from "@/components/ui/checkbox";
import { MainnetWarning } from "@/components/MainnetWarning";
import { isTestnetMode } from "@/config/features";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { apiRequest } from "@/lib/queryClient";
import { useTestMode } from "@/hooks/useTestMode";
import { useToast } from "@/hooks/use-toast";

interface Subscription {
  id: string;
  customerEmail: string;
  customerName: string | null;
  amount: string;
  currency: string;
  interval: "monthly" | "yearly";
  status: "active" | "paused" | "canceled" | "past_due";
  nextBillingAt: string;
  createdAt: string;
  customerWallet?: string | null;
  isAuthorized?: boolean;
}

export default function DashboardSubscriptions() {
  const { testMode } = useTestMode();
  const { toast } = useToast();
  const { premium, isPremium } = useMerchantPremium();
  const { isAdmin } = useAdmin();
  // Check if premium is active (including canceled subscriptions until expiry)
  const hasActivePremium = isPremium ||
    premium?.plan === "premium" ||
    premium?.plan === "enterprise" ||
    (premium?.status === "canceled" && premium?.expiresAt && new Date(premium.expiresAt) > new Date());
  const canSendEmails = isAdmin || hasActivePremium;
  const [createOpen, setCreateOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    customerEmail: "",
    customerName: "",
    amount: "",
    currency: "USDC",
    interval: "monthly" as "monthly" | "yearly",
    gracePeriodDays: 7,
    metadata: "",
    sendSubscriptionActivationEmail: false,
    sendSubscriptionChargedEmail: false,
    sendSubscriptionFailedEmail: false,
  });
  const [showAdvanced, setShowAdvanced] = useState(false);

  const { data: subscriptions = [], isLoading, refetch } = useQuery<Subscription[]>({
    queryKey: ["/api/subscriptions"],
    enabled: true,
  });

  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      return await apiRequest("POST", "/api/subscriptions", data);
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Subscription created" });
      setCreateOpen(false);
      setFormData({ customerEmail: "", customerName: "", amount: "", currency: "USDC", interval: "monthly", gracePeriodDays: 7, metadata: "", sendSubscriptionActivationEmail: false, sendSubscriptionChargedEmail: false, sendSubscriptionFailedEmail: false });
      setShowAdvanced(false);
      refetch();
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to create subscription", variant: "destructive" });
    },
  });

  const pauseMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("POST", `/api/subscriptions/${id}/pause`, {});
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Subscription paused" });
      refetch();
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to pause subscription", variant: "destructive" });
    },
  });

  const resumeMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("POST", `/api/subscriptions/${id}/resume`, {});
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Subscription resumed" });
      refetch();
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to resume subscription", variant: "destructive" });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("POST", `/api/subscriptions/${id}/cancel`, {});
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Subscription canceled" });
      refetch();
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to cancel subscription", variant: "destructive" });
    },
  });

  const handleCreate = () => {
    if (!formData.customerEmail || !formData.amount) {
      toast({ title: "Error", description: "Please fill in all required fields", variant: "destructive" });
      return;
    }
    // Prepare payload - only include metadata if provided and valid JSON
    const payload: any = {
      customerEmail: formData.customerEmail,
      amount: formData.amount,
      currency: formData.currency,
      interval: formData.interval,
      gracePeriodDays: formData.gracePeriodDays,
    };

    if (formData.customerName) {
      payload.customerName = formData.customerName;
    }

    // Build metadata object with email flags
    let metadataObj: any = {};
    if (formData.metadata) {
      try {
        metadataObj = JSON.parse(formData.metadata);
      } catch {
        toast({ title: "Error", description: "Metadata must be valid JSON", variant: "destructive" });
        return;
      }
    }

    // Add email flags to metadata
    if (formData.sendSubscriptionActivationEmail) {
      metadataObj.sendSubscriptionActivationEmail = true;
    }
    if (formData.sendSubscriptionChargedEmail) {
      metadataObj.sendSubscriptionChargedEmail = true;
    }
    if (formData.sendSubscriptionFailedEmail) {
      metadataObj.sendSubscriptionFailedEmail = true;
    }

    if (Object.keys(metadataObj).length > 0) {
      payload.metadata = JSON.stringify(metadataObj);
    }

    createMutation.mutate(payload);
  };

  const getSubscriptionSummary = () => {
    if (!formData.amount || !formData.currency || !formData.interval) {
      return null;
    }
    const intervalText = formData.interval === "monthly" ? "month" : "year";
    return `Customer will be charged ${formData.amount} ${formData.currency} every ${intervalText}. First charge will be created immediately.`;
  };

  const getCheckoutLink = (subscriptionId: string) => {
    const baseUrl = typeof window !== "undefined" ? window.location.origin : "";
    return `${baseUrl}/subscribe/${subscriptionId}`;
  };

  const copyCheckoutLink = async (subscriptionId: string) => {
    const link = getCheckoutLink(subscriptionId);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(subscriptionId);
      toast({ title: "Success", description: "Checkout link copied to clipboard" });
      setTimeout(() => setCopiedId(null), 2000);
    } catch (error) {
      toast({ title: "Error", description: "Failed to copy link", variant: "destructive" });
    }
  };

  const filteredSubscriptions = subscriptions.filter((s) => {
    // Filter by test mode if needed (subscriptions don't have isTest, so show all for now)
    return true;
  });

  const style = {
    "--sidebar-width": "var(--sidebar-width-expanded, 260px)",
    "--sidebar-width-icon": "var(--sidebar-width-collapsed, 72px)",
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full">
        <DashboardSidebar />
        <div className="flex flex-col flex-1 overflow-hidden">
          <header
            className="flex items-center justify-between gap-4 px-6 border-b border-border/50 bg-background/95 backdrop-blur-sm flex-shrink-0"
            style={{ height: 'var(--app-header-height)' }}
          >
            <div className="flex items-center gap-3">
              <SidebarTrigger className="h-6 w-6" />
              <h1 className="text-base font-semibold leading-tight">Subscriptions</h1>
            </div>
            <div className="flex items-center gap-2">
              <StatusIndicator />
              <TestModeToggle />
              <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" className="h-7 text-xs">
                    <Plus className="w-3 h-3 mr-1.5" />
                    Create Subscription
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[500px]">
                  <DialogHeader>
                    <DialogTitle>Create Subscription</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-6 py-2">
                    {/* Basic Section (Default) */}
                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="customer-email" className="text-sm font-medium">
                          Customer Email
                        </Label>
                        <Input
                          id="customer-email"
                          type="email"
                          value={formData.customerEmail}
                          onChange={(e) => setFormData({ ...formData, customerEmail: e.target.value })}
                          placeholder="customer@example.com"
                          className="h-9"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="amount" className="text-sm font-medium">
                          Amount
                        </Label>
                        <NumberInput
                          id="amount"
                          step={0.01}
                          value={formData.amount}
                          onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                          placeholder="99.00"
                          className="h-11 text-lg font-medium tracking-tight"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="interval" className="text-sm font-medium">
                          Billing Interval
                        </Label>
                        <Select value={formData.interval} onValueChange={(v: any) => setFormData({ ...formData, interval: v })}>
                          <SelectTrigger id="interval" className="h-9">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="monthly">Monthly</SelectItem>
                            <SelectItem value="yearly">Yearly</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Advanced Section (Collapsed) */}
                    <Collapsible open={showAdvanced} onOpenChange={setShowAdvanced}>
                      <CollapsibleTrigger asChild>
                        <Button variant="ghost" className="w-full justify-between p-0 h-auto font-normal text-sm text-muted-foreground hover:text-foreground">
                          <span>Advanced Options</span>
                          {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </Button>
                      </CollapsibleTrigger>
                      <CollapsibleContent className="space-y-4 pt-4">
                        <div className="space-y-1.5">
                          <Label htmlFor="grace-period" className="text-sm font-normal text-muted-foreground">
                            Grace Period (days)
                          </Label>
                          <NumberInput
                            id="grace-period"
                            min={0}
                            value={formData.gracePeriodDays.toString()}
                            onChange={(e) => setFormData({ ...formData, gracePeriodDays: parseInt(e.target.value) || 7 })}
                            placeholder="7"
                            className="h-9"
                          />
                        </div>
                        {canSendEmails && (
                          <div className="space-y-3 p-4 rounded-md border border-border/50 bg-muted/30">
                            <Label className="text-sm font-medium flex items-center gap-2">
                              <Mail className="w-4 h-4" />
                              Email Notifications
                            </Label>
                            <p className="text-xs text-muted-foreground">
                              Emails are optional and sent only if enabled.
                            </p>
                            <div className="space-y-2">
                              <div className="flex items-start space-x-2">
                                <Checkbox
                                  id="send-activation-email"
                                  checked={formData.sendSubscriptionActivationEmail}
                                  onCheckedChange={(checked) => setFormData({ ...formData, sendSubscriptionActivationEmail: checked === true })}
                                />
                                <Label htmlFor="send-activation-email" className="text-sm font-normal cursor-pointer">
                                  Email subscription activation
                                </Label>
                              </div>
                              <div className="flex items-start space-x-2">
                                <Checkbox
                                  id="send-charged-email"
                                  checked={formData.sendSubscriptionChargedEmail}
                                  onCheckedChange={(checked) => setFormData({ ...formData, sendSubscriptionChargedEmail: checked === true })}
                                />
                                <Label htmlFor="send-charged-email" className="text-sm font-normal cursor-pointer">
                                  Email every successful billing
                                </Label>
                              </div>
                              <div className="flex items-start space-x-2">
                                <Checkbox
                                  id="send-failed-email"
                                  checked={formData.sendSubscriptionFailedEmail}
                                  onCheckedChange={(checked) => setFormData({ ...formData, sendSubscriptionFailedEmail: checked === true })}
                                />
                                <Label htmlFor="send-failed-email" className="text-sm font-normal cursor-pointer">
                                  Email payment failure
                                </Label>
                              </div>
                            </div>
                          </div>
                        )}
                        <div className="space-y-1.5">
                          <Label htmlFor="metadata" className="text-sm font-normal text-muted-foreground">
                            Metadata (JSON)
                            <span className="text-xs text-muted-foreground ml-1.5 font-normal">(optional)</span>
                          </Label>
                          <Input
                            id="metadata"
                            value={formData.metadata}
                            onChange={(e) => setFormData({ ...formData, metadata: e.target.value })}
                            placeholder='{"order_id": "123"}'
                            className="h-9 font-mono text-xs"
                          />
                        </div>
                      </CollapsibleContent>
                    </Collapsible>

                    {/* Subscription Summary */}
                    {getSubscriptionSummary() && (
                      <div className="rounded-md bg-muted/50 border border-border/50 p-3">
                        <p className="text-sm text-foreground leading-relaxed">
                          {getSubscriptionSummary()}
                        </p>
                      </div>
                    )}

                    <Button
                      onClick={handleCreate}
                      disabled={createMutation.isPending}
                      className="w-full h-10 font-medium"
                    >
                      {createMutation.isPending ? "Starting..." : formData.interval === "monthly" ? "Start monthly billing" : "Start yearly billing"}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </header>

          <main className="flex-1 overflow-auto p-4 lg:p-6">
            <div className="max-w-7xl mx-auto space-y-4">
              {isTestnetMode() && (
                <MainnetWarning feature="Auto-debit subscriptions" />
              )}
              {isLoading ? (
                <div className="text-center py-12 text-muted-foreground">Loading subscriptions...</div>
              ) : filteredSubscriptions.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Repeat className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>No subscriptions yet</p>
                  <p className="text-sm mt-2">Create your first subscription to get started</p>
                </div>
              ) : (
                <div className="grid gap-4">
                  {filteredSubscriptions.map((sub) => (
                    <Card key={sub.id}>
                      <CardHeader>
                        <div className="flex items-center justify-between">
                          <CardTitle className="text-base">{sub.customerName || sub.customerEmail}</CardTitle>
                          <Badge variant={sub.status === "active" ? "default" : "secondary"}>
                            {sub.status}
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-4">
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                            <div>
                              <p className="text-muted-foreground">Amount</p>
                              <p className="font-medium">{sub.amount} {sub.currency}</p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">Interval</p>
                              <p className="font-medium capitalize">{sub.interval}</p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">Next Billing</p>
                              <p className="font-medium">{new Date(sub.nextBillingAt).toLocaleDateString()}</p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">Customer</p>
                              <p className="font-medium text-xs truncate">{sub.customerEmail}</p>
                              {sub.customerWallet && (
                                <p className="text-xs text-muted-foreground font-mono truncate">
                                  {sub.customerWallet.slice(0, 6)}...{sub.customerWallet.slice(-4)}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Checkout Link Section */}
                          <div className="pt-2 border-t">
                            <div className="flex items-center justify-between">
                              <div className="flex-1">
                                <p className="text-xs text-muted-foreground mb-1">Checkout Link</p>
                                <div className="flex items-center gap-2">
                                  <code className="text-xs bg-muted px-2 py-1 rounded flex-1 truncate">
                                    {getCheckoutLink(sub.id)}
                                  </code>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => copyCheckoutLink(sub.id)}
                                    className="h-7"
                                  >
                                    {copiedId === sub.id ? (
                                      <Check className="w-3 h-3" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => window.open(getCheckoutLink(sub.id), "_blank")}
                                    className="h-7"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                  </Button>
                                </div>
                              </div>
                            </div>
                            {sub.isAuthorized && (
                              <p className="text-xs text-green-600 dark:text-green-400 mt-2">
                                ✓ Authorized - Payments will be collected automatically
                              </p>
                            )}
                            {!sub.isAuthorized && (
                              <p className="text-xs text-muted-foreground mt-2">
                                Customer needs to authorize this subscription via the checkout link
                              </p>
                            )}
                          </div>

                          {/* Action Buttons */}
                          <div className="flex items-center gap-2 pt-2 border-t">
                            {sub.status === "active" && (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => pauseMutation.mutate(sub.id)}
                                  disabled={pauseMutation.isPending}
                                >
                                  <Pause className="w-3 h-3 mr-1.5" />
                                  Pause
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => cancelMutation.mutate(sub.id)}
                                  disabled={cancelMutation.isPending}
                                >
                                  <X className="w-3 h-3 mr-1.5" />
                                  Cancel
                                </Button>
                              </>
                            )}
                            {sub.status === "paused" && (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => resumeMutation.mutate(sub.id)}
                                  disabled={resumeMutation.isPending}
                                >
                                  <Play className="w-3 h-3 mr-1.5" />
                                  Resume
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => cancelMutation.mutate(sub.id)}
                                  disabled={cancelMutation.isPending}
                                >
                                  <X className="w-3 h-3 mr-1.5" />
                                  Cancel
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

