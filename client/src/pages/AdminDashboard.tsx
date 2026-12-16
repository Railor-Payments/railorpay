import { useQuery, useMutation } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { useState, useRef, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Shield, Users, CreditCard, Settings, LogOut, FileText, AlertTriangle, ArrowLeft, Bell, Loader2, UserPlus, Copy, CheckCircle2, XCircle, Clock, Plus, ExternalLink, Mail } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import Visibility from "@/components/admin/Visibility";
import { AdminInvites } from "@/components/admin/AdminInvites";
import { AdminEmailControls } from "@/components/admin/AdminEmailControls";
import { AdminConfig } from "@/components/admin/AdminConfig";
import { AdminBlocklist } from "@/components/admin/AdminBlocklist";
import { AdminAuditLogs } from "@/components/admin/AdminAuditLogs";

export default function AdminDashboard() {
  const [location, setLocation] = useLocation();
  const { toast } = useToast();

  const { data: adminUser, isError } = useQuery({
    queryKey: ["/api/admin/me"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/admin/me");
      if (!response.ok) {
        throw new Error("Not authenticated");
      }
      return await response.json();
    },
    retry: false,
  });

  // Redirect to login if not authenticated
  if (isError) {
    setLocation("/admin/login");
    return null;
  }

  const handleLogout = async () => {
    try {
      await apiRequest("POST", "/api/admin/logout");
      sessionStorage.setItem("admin_logout", "true");
      setLocation("/admin/login");
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  if (!adminUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <Shield className="w-12 h-12 text-primary mx-auto mb-4" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  // Determine current section from route
  const currentSection = location.split("/").pop() || "dashboard";
  const isMainDashboard = currentSection === "dashboard" || location === "/admin";

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Link href="/" className="flex-none"><img src="/brand/railor-pay-mark.svg" width="37" height="38" alt="Railor Pay" /></Link>
              <div>
                <h1 className="text-lg sm:text-2xl font-bold" style={{ fontFamily: "var(--pay-display)" }}>Railor Pay admin</h1>
                <p className="text-sm text-muted-foreground">
                  Welcome, {adminUser.name || adminUser.email}
                </p>
              </div>
            </div>
            <Button variant="outline" onClick={handleLogout} className="min-h-11 shrink-0">
              <LogOut className="w-4 h-4 mr-2" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {!isMainDashboard && (
          <Button
            variant="ghost"
            onClick={() => setLocation("/admin/dashboard")}
            className="mb-4"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Dashboard
          </Button>
        )}

        {isMainDashboard ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <Link href="/admin/aeo" className="rounded-xl border bg-card p-6 hover:border-primary/50">
              <h2 className="text-xl font-semibold">AI visibility</h2>
              <p className="mt-2 text-sm text-muted-foreground">Track answers, citations and merchant signups.</p>
              <span className="mt-5 block text-sm font-medium">View dashboard →</span>
            </Link>
            {/* Merchants Card */}
            <Card
              className="cursor-pointer hover:border-primary/50 transition-colors"
              onClick={() => setLocation("/admin/merchants")}
            >
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-primary" />
                  Merchants
                </CardTitle>
                <CardDescription>Manage all merchants</CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant="ghost" className="w-full justify-start">
                  View All Merchants →
                </Button>
              </CardContent>
            </Card>

            {/* Payments Card */}
            <Card
              className="cursor-pointer hover:border-primary/50 transition-colors"
              onClick={() => setLocation("/admin/payments")}
            >
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-primary" />
                  Payments
                </CardTitle>
                <CardDescription>View all payments</CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant="ghost" className="w-full justify-start">
                  View All Payments →
                </Button>
              </CardContent>
            </Card>

            {/* Change Requests Card */}
            <Card
              className="cursor-pointer hover:border-primary/50 transition-colors"
              onClick={() => setLocation("/admin/change-requests")}
            >
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-primary" />
                  Change Requests
                </CardTitle>
                <CardDescription>Review business name changes</CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant="ghost" className="w-full justify-start">
                  Review Requests →
                </Button>
              </CardContent>
            </Card>

            {/* Config Card */}
            <Card
              className="cursor-pointer hover:border-primary/50 transition-colors"
              onClick={() => setLocation("/admin/config")}
            >
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Settings className="w-5 h-5 text-primary" />
                  Configuration
                </CardTitle>
                <CardDescription>System settings</CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant="ghost" className="w-full justify-start">
                  Manage Config →
                </Button>
              </CardContent>
            </Card>

            {/* Blocklist Card */}
            <Card
              className="cursor-pointer hover:border-primary/50 transition-colors"
              onClick={() => setLocation("/admin/blocklist")}
            >
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-primary" />
                  Blocklist
                </CardTitle>
                <CardDescription>Manage blocked entities</CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant="ghost" className="w-full justify-start">
                  Manage Blocklist →
                </Button>
              </CardContent>
            </Card>

            {/* Audit Logs Card */}
            <Card
              className="cursor-pointer hover:border-primary/50 transition-colors"
              onClick={() => setLocation("/admin/logs")}
            >
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-primary" />
                  Audit Logs
                </CardTitle>
                <CardDescription>View system audit trail</CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant="ghost" className="w-full justify-start">
                  View Logs →
                </Button>
              </CardContent>
            </Card>

            {/* Notifications Card */}
            <Card
              className="cursor-pointer hover:border-primary/50 transition-colors"
              onClick={() => setLocation("/admin/notifications")}
            >
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="w-5 h-5 text-primary" />
                  Notifications
                </CardTitle>
                <CardDescription>Send notifications to merchants</CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant="ghost" className="w-full justify-start">
                  Send Notifications →
                </Button>
              </CardContent>
            </Card>

            {/* Invites Card */}
            <Card
              className="cursor-pointer hover:border-primary/50 transition-colors"
              onClick={() => setLocation("/admin/invites")}
            >
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-primary" />
                  Invite Codes
                </CardTitle>
                <CardDescription>Manage invite codes</CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant="ghost" className="w-full justify-start">
                  Manage Invites →
                </Button>
              </CardContent>
            </Card>

            {/* Email Controls Card */}
            <Card
              className="cursor-pointer hover:border-primary/50 transition-colors"
              onClick={() => setLocation("/admin/email")}
            >
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Mail className="w-5 h-5 text-primary" />
                  Email Controls
                </CardTitle>
                <CardDescription>Manage platform email settings</CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant="ghost" className="w-full justify-start">
                  Manage Emails →
                </Button>
              </CardContent>
            </Card>
          </div>
        ) : (
          currentSection === "aeo" ? <Visibility /> : <AdminSectionContent section={currentSection} />
        )}
      </main>
    </div>
  );
}

function AdminSectionContent({ section }: { section: string }) {
  const { toast } = useToast();

  // Merchants section
  const { data: merchants, isLoading: merchantsLoading } = useQuery({
    queryKey: ["/api/admin/merchants"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/admin/merchants");
      if (!response.ok) throw new Error("Failed to fetch merchants");
      return await response.json();
    },
    enabled: section === "merchants",
  });

  // Payments section
  const { data: payments, isLoading: paymentsLoading } = useQuery({
    queryKey: ["/api/admin/payments"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/admin/payments");
      if (!response.ok) throw new Error("Failed to fetch payments");
      return await response.json();
    },
    enabled: section === "payments",
  });

  // Change requests section
  const { data: changeRequests, isLoading: changeRequestsLoading } = useQuery({
    queryKey: ["/api/admin/change-requests"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/admin/change-requests");
      if (!response.ok) throw new Error("Failed to fetch change requests");
      return await response.json();
    },
    enabled: section === "change-requests",
  });

  // Merchants for notification selection
  const { data: allMerchants } = useQuery({
    queryKey: ["/api/admin/merchants"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/admin/merchants");
      if (!response.ok) throw new Error("Failed to fetch merchants");
      return await response.json();
    },
    enabled: section === "notifications",
  });

  if (section === "merchants") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>All Merchants</CardTitle>
          <CardDescription>Manage and view all registered merchants</CardDescription>
        </CardHeader>
        <CardContent>
          {merchantsLoading ? (
            <div className="text-center py-8">
              <p className="text-muted-foreground">Loading merchants...</p>
            </div>
          ) : merchants && merchants.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {merchants.map((merchant: any) => (
                  <TableRow key={merchant.id}>
                    <TableCell>{merchant.name}</TableCell>
                    <TableCell>{merchant.email || "N/A"}</TableCell>
                    <TableCell>{new Date(merchant.createdAt).toLocaleDateString()}</TableCell>
                    <TableCell>
                      <span className={`px-2 py-1 rounded text-xs ${merchant.active ? "bg-green-500/20 text-green-500" : "bg-red-500/20 text-red-500"}`}>
                        {merchant.active ? "Active" : "Inactive"}
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-8">
              <p className="text-muted-foreground">No merchants found</p>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  if (section === "payments") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>All Payments</CardTitle>
          <CardDescription>View all payments across all merchants</CardDescription>
        </CardHeader>
        <CardContent>
          {paymentsLoading ? (
            <div className="text-center py-8">
              <p className="text-muted-foreground">Loading payments...</p>
            </div>
          ) : payments && payments.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.slice(0, 20).map((payment: any) => (
                  <TableRow key={payment.id}>
                    <TableCell className="font-mono text-xs">{payment.id.slice(0, 8)}...</TableCell>
                    <TableCell>{payment.amount} {payment.currency}</TableCell>
                    <TableCell>
                      <span className={`px-2 py-1 rounded text-xs ${payment.status === "confirmed" ? "bg-green-500/20 text-green-500" :
                        payment.status === "pending" ? "bg-yellow-500/20 text-yellow-500" :
                          "bg-red-500/20 text-red-500"
                        }`}>
                        {payment.status}
                      </span>
                    </TableCell>
                    <TableCell>{new Date(payment.createdAt).toLocaleDateString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-8">
              <p className="text-muted-foreground">No payments found</p>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  if (section === "change-requests") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Business Name Change Requests</CardTitle>
          <CardDescription>Review and approve business name change requests</CardDescription>
        </CardHeader>
        <CardContent>
          {changeRequestsLoading ? (
            <div className="text-center py-8">
              <p className="text-muted-foreground">Loading change requests...</p>
            </div>
          ) : changeRequests && changeRequests.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Merchant</TableHead>
                  <TableHead>Current Name</TableHead>
                  <TableHead>Requested Name</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Requested</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {changeRequests.map((request: any) => (
                  <TableRow key={request.id}>
                    <TableCell className="font-mono text-xs">{request.merchantId?.slice(0, 8)}...</TableCell>
                    <TableCell>{request.currentName || "N/A"}</TableCell>
                    <TableCell>{request.requestedName}</TableCell>
                    <TableCell>
                      <span className={`px-2 py-1 rounded text-xs ${request.status === "approved" ? "bg-green-500/20 text-green-500" :
                        request.status === "rejected" ? "bg-red-500/20 text-red-500" :
                          "bg-yellow-500/20 text-yellow-500"
                        }`}>
                        {request.status}
                      </span>
                    </TableCell>
                    <TableCell>{new Date(request.createdAt).toLocaleDateString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-8">
              <p className="text-muted-foreground">No change requests found</p>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  if (section === "config") {
    return <AdminConfig />;
  }

  if (section === "blocklist") {
    return <AdminBlocklist />;
  }

  if (section === "logs") {
    return <AdminAuditLogs />;
  }

  if (section === "notifications") {
    return <NotificationsSection merchants={allMerchants || []} />;
  }

  if (section === "invites") {
    return <AdminInvites />;
  }

  if (section === "email") {
    return <AdminEmailControls />;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{section.charAt(0).toUpperCase() + section.slice(1).replace(/-/g, " ")}</CardTitle>
        <CardDescription>This section is coming soon</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-muted-foreground">This feature is under development.</p>
      </CardContent>
    </Card>
  );
}

function NotificationsSection({ merchants }: { merchants: any[] }) {
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [type, setType] = useState<"info" | "warning" | "success" | "error">("info");
  const [selectedMerchantId, setSelectedMerchantId] = useState<string>("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const dialogKeyRef = useRef(0);

  // Reset form when dialog opens to ensure clean state and prevent portal cleanup issues
  useEffect(() => {
    if (dialogOpen) {
      dialogKeyRef.current += 1;
      // Reset form when dialog opens to ensure clean state
      setTitle("");
      setMessage("");
      setSelectedMerchantId("all");
      setType("info");
    }
  }, [dialogOpen]);

  const handleDialogOpenChange = (open: boolean) => {
    setDialogOpen(open);
  };

  const sendNotificationMutation = useMutation({
    mutationFn: async (data: {
      merchantId?: string;
      title: string;
      message: string;
      type: "info" | "warning" | "success" | "error";
    }) => {
      const response = await apiRequest("POST", "/api/admin/notifications/send", data);
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to send notification");
      }
      return await response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Notification sent",
        description: selectedMerchantId !== "all"
          ? "Notification sent to selected merchant"
          : `Notification sent to ${data.count || 0} merchants`,
      });
      // Close dialog - form will be reset when dialog opens again
      setDialogOpen(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to send notification",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSend = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.preventDefault();
    e?.stopPropagation();

    if (!title.trim() || !message.trim()) {
      toast({
        title: "Validation error",
        description: "Title and message are required",
        variant: "destructive",
      });
      return;
    }

    sendNotificationMutation.mutate({
      merchantId: selectedMerchantId === "all" ? undefined : selectedMerchantId,
      title: title.trim(),
      message: message.trim(),
      type,
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bell className="w-5 h-5 text-primary" />
          Send Notifications
        </CardTitle>
        <CardDescription>
          Send notifications to specific merchants or broadcast to all merchants
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <Dialog open={dialogOpen} onOpenChange={handleDialogOpenChange}>
          <DialogTrigger asChild>
            <Button className="w-full">
              <Bell className="w-4 h-4 mr-2" />
              Send New Notification
            </Button>
          </DialogTrigger>
          <DialogContent
            key={`dialog-${dialogKeyRef.current}`}
            className="sm:max-w-[500px]"
          >
            <DialogHeader>
              <DialogTitle>Send Notification</DialogTitle>
              <DialogDescription>
                Send a notification to a specific merchant or all merchants
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="merchant">Merchant (Optional)</Label>
                <Select
                  value={selectedMerchantId}
                  onValueChange={setSelectedMerchantId}
                  key={`merchant-select-${dialogKeyRef.current}`}
                >
                  <SelectTrigger id="merchant">
                    <SelectValue placeholder="Select merchant (leave empty for all)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Merchants</SelectItem>
                    {merchants.map((merchant) => (
                      <SelectItem key={merchant.id} value={merchant.id}>
                        {merchant.name} ({merchant.id.slice(0, 8)}...)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Leave empty to send to all merchants
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="type">Notification Type</Label>
                <Select
                  value={type}
                  onValueChange={(value: any) => setType(value)}
                  key={`type-select-${dialogKeyRef.current}`}
                >
                  <SelectTrigger id="type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="info">Info</SelectItem>
                    <SelectItem value="success">Success</SelectItem>
                    <SelectItem value="warning">Warning</SelectItem>
                    <SelectItem value="error">Error</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="title">Title *</Label>
                <Input
                  id="title"
                  placeholder="Notification title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="message">Message *</Label>
                <Textarea
                  id="message"
                  placeholder="Notification message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={4}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleDialogOpenChange(false)}
                disabled={sendNotificationMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleSend}
                disabled={sendNotificationMutation.isPending || !title.trim() || !message.trim()}
              >
                {sendNotificationMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Bell className="w-4 h-4 mr-2" />
                    Send Notification
                  </>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <div className="bg-muted/50 border border-border rounded-lg p-4">
          <h3 className="font-semibold mb-2">How it works:</h3>
          <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
            <li>Select a specific merchant to send a targeted notification</li>
            <li>Leave merchant selection empty to broadcast to all merchants</li>
            <li>Choose the notification type (info, success, warning, or error)</li>
            <li>Merchants will see notifications in their dashboard</li>
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
