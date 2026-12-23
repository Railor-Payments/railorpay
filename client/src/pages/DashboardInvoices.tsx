import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Download, Eye, FileText, Link2, MoreHorizontal, Plus } from "lucide-react";
import type { Invoice } from "@shared/schema";
import { Page } from "@/components/desk/Page";
import { AmountInput } from "@/components/desk/fields";
import { Amount, Blank, CopyButton, Failed, Figures, Pane, RowsWait, Status, useNew } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useAdmin } from "@/hooks/useAdmin";
import { useMerchantPremium } from "@/hooks/useMerchantPremium";
import { useTestMode } from "@/hooks/useTestMode";
import { useToast } from "@/hooks/use-toast";
import { exportInvoicesToCSV, exportInvoiceToCSV } from "@/lib/csvExport";
import { apiRequest } from "@/lib/queryClient";

const invoiceSchema = z.object({
  amount: z.string().min(1).refine((v) => !isNaN(parseFloat(v)) && parseFloat(v) > 0),
  customerEmail: z.string().email(),
  customerName: z.string().optional(),
  description: z.string().optional(),
  sendInvoiceEmail: z.boolean().optional(),
});

type InvoiceFormData = z.infer<typeof invoiceSchema>;

export default function DashboardInvoices() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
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

  const { data: invoices = [], isLoading, isError, refetch } = useQuery<Invoice[]>({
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

  useNew(() => setOpen(true));
  const unpaid = (invoice: Invoice) => invoice.status !== "paid" && invoice.status !== "cancelled";
  const total = (list: Invoice[]) => list.filter(invoice => invoice.currency === "USDC").reduce((sum, invoice) => sum + parseFloat(invoice.amount), 0);
  const term = search.trim().toLowerCase();
  const shown = !term ? invoices : invoices.filter(invoice => [invoice.invoiceNumber, invoice.customerEmail, invoice.customerName, invoice.description].some(text => text?.toLowerCase().includes(term)));

  return <Page title="Invoices" search={search} onSearch={setSearch} searchLabel="Search invoices" actions={<>
    {invoices.length > 0 && <Button variant="outline" onClick={handleExportCSV}><Download/>Export CSV</Button>}
    <Button onClick={() => setOpen(true)} data-testid="button-create-invoice"><Plus/>Create invoice</Button>
  </>}>
    {invoices.length > 0 && <Figures items={[
      { label: "Waiting for payment", value: <Amount value={total(invoices.filter(unpaid))} currency="USDC"/> },
      { label: "Paid", value: <Amount value={total(invoices.filter(invoice => invoice.status === "paid"))} currency="USDC"/> },
      { label: "Invoices", value: invoices.length },
    ]}/>}

    <Pane flush>
      {isLoading ? <RowsWait rows={6}/>
        : isError ? <Failed retry={() => void refetch()}>Invoices could not load.</Failed>
        : !invoices.length ? <Blank icon={FileText} title="No invoices yet" action={{ label: "Create invoice", onClick: () => setOpen(true) }}>Bill a client in USDC. They get a pay link, and the invoice marks itself paid when the transfer confirms.</Blank>
        : !shown.length ? <Blank title="No invoices match">Clear the search to see them all.</Blank>
        : <div className="sheet"><Table>
          <TableHeader><TableRow><TableHead>Customer</TableHead><TableHead className="text-right">Amount</TableHead><TableHead>Status</TableHead><TableHead>Date</TableHead><TableHead><span className="sr-only">Invoice actions</span></TableHead></TableRow></TableHeader>
          <TableBody>{shown.map(invoice => <TableRow key={invoice.id} data-testid={`invoice-row-${invoice.id}`}>
            <TableCell>
              <a href={`/invoice/${invoice.id}`} target="_blank" rel="noopener" className="block truncate font-medium underline-offset-4 hover:underline sm:max-w-[34ch]">{invoice.customerName || invoice.customerEmail}</a>
              <span className="mono block text-sm !text-[var(--text-3)]">{invoice.invoiceNumber}</span>
            </TableCell>
            <TableCell data-end="true" className="text-right"><Amount value={invoice.amount} currency={invoice.currency}/></TableCell>
            <TableCell><Status value={invoice.status} tone={invoice.status === "sent" ? "wait" : undefined}/></TableCell>
            <TableCell data-end="true" className="text-[var(--text-2)]">{new Date(invoice.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</TableCell>
            <TableCell data-full="true"><div className="sheet-acts">
              {unpaid(invoice) && <Button variant="outline" size="sm" onClick={() => markPaidMutation.mutate(invoice.id)} disabled={markPaidMutation.isPending} data-testid={`mark-paid-${invoice.id}`}>Mark paid</Button>}
              {unpaid(invoice) && <CopyButton text={`${window.location.origin}/invoice/${invoice.id}`} label="Copy link"/>}
              {!unpaid(invoice) && <Button asChild variant="outline" size="sm"><a href={`/invoice/${invoice.id}`} target="_blank" rel="noopener noreferrer">View</a></Button>}
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-9 w-9" aria-label="More invoice actions"><MoreHorizontal/></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => window.open(`/invoice/${invoice.id}`, "_blank")}><Eye/>View invoice</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => void copyInvoiceLink(invoice.id)}><Link2/>Copy invoice link</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => window.open(`/invoice/${invoice.id}/download`, "_blank")}><FileText/>Download PDF</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleExportSingleInvoice(invoice)}><Download/>Export as CSV</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div></TableCell>
          </TableRow>)}</TableBody>
        </Table></div>}
    </Pane>

    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Create an invoice</DialogTitle>
          <DialogDescription>Your customer can pay from the invoice itself.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(data => createMutation.mutate(data))} className="form">
            <FormField control={form.control} name="amount" render={({ field }) => <FormItem>
              <FormLabel>Amount</FormLabel>
              <FormControl><AmountInput {...field} currency="USDC" data-testid="input-invoice-amount"/></FormControl>
              <FormMessage/>
            </FormItem>}/>
            <div className="form-pair">
              <FormField control={form.control} name="customerEmail" render={({ field }) => <FormItem>
                <FormLabel>Customer email</FormLabel>
                <FormControl><Input type="email" placeholder="customer@example.com" {...field} data-testid="input-invoice-email"/></FormControl>
                <FormMessage/>
              </FormItem>}/>
              <FormField control={form.control} name="customerName" render={({ field }) => <FormItem>
                <FormLabel>Customer name (optional)</FormLabel>
                <FormControl><Input placeholder="Company or person" {...field} data-testid="input-invoice-name"/></FormControl>
                <FormMessage/>
              </FormItem>}/>
            </div>
            <FormField control={form.control} name="description" render={({ field }) => <FormItem>
              <FormLabel>What is it for? (optional)</FormLabel>
              <FormControl><Textarea placeholder="Brand audit, October" {...field} data-testid="input-invoice-description"/></FormControl>
              <FormMessage/>
            </FormItem>}/>
            {canSendEmails && <FormField control={form.control} name="sendInvoiceEmail" render={({ field }) =>
              <label className="check"><input type="checkbox" checked={field.value || false} onChange={event => field.onChange(event.target.checked)}/><span>Email the invoice to the customer<small>Only sent when this is ticked.</small></span></label>}/>}
            <div className="dlg-foot">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createMutation.isPending} data-testid="button-submit-invoice">{createMutation.isPending ? "Creating…" : "Create invoice"}</Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  </Page>;
}
