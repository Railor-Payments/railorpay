import { TokenLogo } from "@/components/TokenLogo";
import { EmptyState } from "@/components/EmptyState";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Plus, Loader2, FileText, Download, MoreHorizontal, Eye, ExternalLink, Mail, Link2 } from "lucide-react";
import { useTestMode } from "@/hooks/useTestMode";
import type { Invoice } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { DashboardHeader } from "@/components/DashboardHeader";
import { exportInvoicesToCSV, exportInvoiceToCSV } from "@/lib/csvExport";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMerchantPremium } from "@/hooks/useMerchantPremium";
import { useAdmin } from "@/hooks/useAdmin";
import { Checkbox } from "@/components/ui/checkbox";

const invoiceSchema = z.object({
  amount: z.string().min(1).refine((v) => !isNaN(parseFloat(v)) && parseFloat(v) > 0),
  customerEmail: z.string().email(),
  customerName: z.string().optional(),
  description: z.string().optional(),
  sendInvoiceEmail: z.boolean().optional(),
});

type InvoiceFormData = z.infer<typeof invoiceSchema>;

// Status type mapping for semantic classes
const invoiceStatusTypes: Record<string, "success" | "failed" | "error" | "pending"> = {
  draft: "pending",
  sent: "pending",
  paid: "success",
  overdue: "failed",
  cancelled: "pending",
};

export default function DashboardInvoices() {
  const [open, setOpen] = useState(false);
  const { toast } = useToast();
  const { testMode } = useTestMode();
  const queryClient = useQueryClient();
  const copyInvoiceLink = async (id: string) => {
    const url = `${window.location.origin}/invoice/${id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: "Invoice link copied", description: "Send it to your customer. They can pay from the invoice." });
    } catch {
      toast({ title: "Copy this link", description: url });
    }
  };
  const { premium, isPremium } = useMerchantPremium();
  const { isAdmin } = useAdmin();
  // Check if premium is active (including canceled subscriptions until expiry)
  const hasActivePremium = isPremium || 
    premium?.plan === "premium" || 
    premium?.plan === "enterprise" ||
    (premium?.status === "canceled" && premium?.expiresAt && new Date(premium.expiresAt) > new Date());
  const canSendEmails = isAdmin || hasActivePremium;

  const { data: invoices = [], isLoading } = useQuery<Invoice[]>({
    queryKey: ["/api/invoices"],
    staleTime: 30 * 1000, // 30 seconds
    gcTime: 5 * 60 * 1000, // 5 minutes
  });

  const form = useForm<InvoiceFormData>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: { amount: "", customerEmail: "", customerName: "", description: "", sendInvoiceEmail: false },
  });

  const createMutation = useMutation({
    mutationFn: async (data: InvoiceFormData) => {
      // Backend expects amount as string, not number
      const response = await apiRequest("POST", "/api/invoices", { 
        ...data, 
        amount: data.amount, // Keep as string
        currency: "USDC", // Add currency explicitly
        isTest: testMode,
        sendInvoiceEmail: data.sendInvoiceEmail || false, // Email opt-in flag
      });
      return await response.json();
    },
    onSuccess: (invoice: Invoice) => {
      void copyInvoiceLink(invoice.id);
      queryClient.invalidateQueries({ queryKey: ["/api/invoices"] });
      form.reset();
      setOpen(false);
    },
    onError: (error: Error) => {
      console.error("Create invoice error:", error);
      toast({ 
        title: "Error", 
        description: error.message || "Failed to create invoice", 
        variant: "destructive" 
      });
    },
  });

  const markPaidMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiRequest("POST", `/api/invoices/${id}/mark-paid`, {});
      return await response.json();
    },
    onSuccess: () => {
      toast({ title: "Invoice Paid", description: "Invoice marked as paid." });
      queryClient.invalidateQueries({ queryKey: ["/api/invoices"] });
    },
  });

  const handleExportCSV = () => {
    exportInvoicesToCSV(invoices);
    toast({ title: "Export Started", description: "Invoice CSV export has been downloaded." });
  };

  const handleExportSingleInvoice = (invoice: Invoice) => {
    exportInvoiceToCSV(invoice);
    toast({ title: "Export Started", description: "Invoice CSV export has been downloaded." });
  };

  const style = { 
    "--sidebar-width": "var(--sidebar-width-expanded, 260px)", 
    "--sidebar-width-icon": "var(--sidebar-width-collapsed, 72px)" 
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full" data-testid="page-dashboard-invoices">
        <DashboardSidebar />
        <div className="flex flex-col flex-1 overflow-hidden">
          <DashboardHeader
            title="Invoices"
            subtitle="Create and manage invoices"
            rightContent={
              <>
                {invoices.length > 0 && (
                  <Button variant="outline" size="sm" onClick={handleExportCSV} className="h-7 text-xs">
                    <Download className="w-3 h-3 mr-1.5" />
                    Export CSV
                  </Button>
                )}
                <Dialog open={open} onOpenChange={setOpen}>
                  <DialogTrigger asChild>
                    <Button className="gap-2" data-testid="button-create-invoice">
                      <Plus className="w-4 h-4" />
                      Create Invoice
                    </Button>
                  </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create Invoice</DialogTitle>
                  <DialogDescription>Create a new invoice for your customer.</DialogDescription>
                </DialogHeader>
                <Form {...form}>
                  <form onSubmit={form.handleSubmit((d) => createMutation.mutate(d))} className="space-y-4">
                    <FormField
                      control={form.control}
                      name="amount"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Amount (<TokenLogo currency="USDC" size={16}/> USDC)</FormLabel>
                          <FormControl>
                            <NumberInput step={0.01} placeholder="0.00" {...field} data-testid="input-invoice-amount" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="customerEmail"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Customer Email</FormLabel>
                          <FormControl>
                            <Input type="email" placeholder="customer@example.com" {...field} data-testid="input-invoice-email" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="customerName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Customer Name (optional)</FormLabel>
                          <FormControl>
                            <Input placeholder="John Doe" {...field} data-testid="input-invoice-name" />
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
                          <FormLabel>Description (optional)</FormLabel>
                          <FormControl>
                            <Textarea placeholder="Invoice details..." {...field} data-testid="input-invoice-description" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    {canSendEmails && (
                      <FormField
                        control={form.control}
                        name="sendInvoiceEmail"
                        render={({ field }) => (
                          <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                            <FormControl>
                              <Checkbox
                                checked={field.value}
                                onCheckedChange={field.onChange}
                              />
                            </FormControl>
                            <div className="space-y-1 leading-none">
                              <FormLabel className="flex items-center gap-2 cursor-pointer">
                                <Mail className="w-4 h-4" />
                                Send invoice to customer email
                              </FormLabel>
                              <p className="text-xs text-muted-foreground">
                                Emails are optional and sent only if enabled.
                              </p>
                            </div>
                          </FormItem>
                        )}
                      />
                    )}
                    <div className="flex justify-end gap-3 pt-4">
                      <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                      <Button type="submit" disabled={createMutation.isPending} data-testid="button-submit-invoice">
                        {createMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                        Create Invoice
                      </Button>
                    </div>
                  </form>
                </Form>
              </DialogContent>
            </Dialog>
              </>
            }
          />

          <main className="flex-1 overflow-auto p-4 lg:p-6">
            <div className="max-w-7xl mx-auto">
              <Card className="bg-card/50 backdrop-blur-sm">
                <CardHeader>
                  <CardTitle>All Invoices</CardTitle>
                </CardHeader>
                <CardContent>
                  {isLoading ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader2 className="w-6 h-6 animate-spin" />
                    </div>
                  ) : invoices.length === 0 ? (
                    <EmptyState
                      icon={FileText}
                      title="No invoices yet"
                      description="Bill a client in USDC or EURC. They get a pay link, and the invoice marks itself paid when the transfer confirms."
                      action={{ label: "Create invoice", onClick: () => setOpen(true) }}
                    />
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Invoice</TableHead>
                          <TableHead>Customer</TableHead>
                          <TableHead>Amount</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Date</TableHead>
                          <TableHead></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {invoices.map((invoice) => (
                          <TableRow key={invoice.id} data-testid={`invoice-row-${invoice.id}`}>
                            <TableCell className="font-mono text-sm">{invoice.invoiceNumber}</TableCell>
                            <TableCell>
                              {invoice.customerName && <div>{invoice.customerName}</div>}
                              <div className="text-sm text-muted-foreground">{invoice.customerEmail}</div>
                            </TableCell>
                            <TableCell className="font-medium">
                              <TokenLogo currency={invoice.currency}/> {parseFloat(invoice.amount).toLocaleString("en-US", { minimumFractionDigits: 2 })} {invoice.currency}
                            </TableCell>
                            <TableCell>
                              {(() => {
                                const statusType = invoiceStatusTypes[invoice.status] || "pending";
                                const statusClass = statusType === "failed" || statusType === "error" ? "status-failed" : 
                                                   statusType === "success" ? "status-success" : "status-pending";
                                return (
                                  <Badge variant="outline" className={`status-pill ${statusClass} capitalize`}>
                                    {invoice.status}
                                  </Badge>
                                );
                              })()}
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {new Date(invoice.createdAt).toLocaleDateString()}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                {invoice.status !== "paid" && invoice.status !== "cancelled" && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => markPaidMutation.mutate(invoice.id)}
                                    disabled={markPaidMutation.isPending}
                                    data-testid={`mark-paid-${invoice.id}`}
                                  >
                                    Mark Paid
                                  </Button>
                                )}
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                                      <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem
                                      onClick={() => window.open(`/invoice/${invoice.id}`, "_blank")}
                                    >
                                      <Eye className="mr-2 h-4 w-4" />
                                      View Invoice
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => void copyInvoiceLink(invoice.id)}>
                                      <Link2 className="mr-2 h-4 w-4" />
                                      Copy invoice link
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={() => window.open(`/invoice/${invoice.id}/download`, "_blank")}
                                    >
                                      <Download className="mr-2 h-4 w-4" />
                                      Download PDF
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={() => handleExportSingleInvoice(invoice)}
                                    >
                                      <Download className="mr-2 h-4 w-4" />
                                      Export as CSV
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
