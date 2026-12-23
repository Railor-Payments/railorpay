import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, Users } from "lucide-react";
import type { Payment } from "@shared/schema";
import { Page } from "@/components/desk/Page";
import { Amount, Blank, Failed, Pane, RowsWait } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useTestMode } from "@/hooks/useTestMode";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

const createCustomerSchema = z.object({
  email: z.string().email("Invalid email"),
  name: z.string().optional(),
});

type CreateCustomerFormData = z.infer<typeof createCustomerSchema>;

interface Customer {
  email: string;
  paymentCount: number;
  /** Confirmed payments, kept apart by currency. */
  spent: Record<string, number>;
  lastPayment?: Date;
}

export default function DashboardCustomers() {
  const { testMode } = useTestMode();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const { data: payments = [], isLoading, isError, refetch } = useQuery<Payment[]>({
    queryKey: ["/api/payments"],
  });

  // Extract customers from payments
  const customerMap = new Map<string, Customer>();
  
  payments
    .filter((p) => p.customerEmail && (p.isTest === testMode || p.isTest === undefined))
    .forEach((payment) => {
      const email = payment.customerEmail!;
      if (!customerMap.has(email)) {
        customerMap.set(email, {
          email,
          paymentCount: 0,
          spent: {},
        });
      }
      const customer = customerMap.get(email)!;
      customer.paymentCount += 1;
      if (payment.status === "confirmed") {
        customer.spent[payment.currency] = (customer.spent[payment.currency] ?? 0) + parseFloat(payment.amount);
      }
      if (!customer.lastPayment || new Date(payment.createdAt) > customer.lastPayment) {
        customer.lastPayment = new Date(payment.createdAt);
      }
    });

  const customers = Array.from(customerMap.values());

  const form = useForm<CreateCustomerFormData>({
    resolver: zodResolver(createCustomerSchema),
    defaultValues: {
      email: "",
      name: "",
    },
  });

  const createCustomerMutation = useMutation({
    mutationFn: async (data: CreateCustomerFormData) => {
      // For v1, we just create a payment with the customer email
      // In a full implementation, this would create a customer record
      const response = await apiRequest("POST", "/api/payments", {
        amount: "0.01", // Minimal test payment
        currency: "USDC",
        description: `Test customer: ${data.name || data.email}`,
        customerEmail: data.email,
        isTest: testMode,
      });
      return await response.json();
    },
    onSuccess: () => {
      toast({
        title: "Customer Added",
        description: "Test customer created successfully.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/payments"] });
      form.reset();
      setOpen(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create customer",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: CreateCustomerFormData) => {
    if (!testMode) {
      toast({
        title: "Test Mode Only",
        description: "Adding test customers is only available in test mode.",
        variant: "destructive",
      });
      return;
    }
    createCustomerMutation.mutate(data);
  };

  const term = search.trim().toLowerCase();
  const shown = customers.filter(customer => customer.email.toLowerCase().includes(term));

  return <Page title="Customers" search={search} onSearch={setSearch} searchLabel="Search customers" actions={testMode && <Button variant="outline" onClick={() => setOpen(true)}><Plus/>Add test customer</Button>}>
    <Pane flush>
      {isLoading ? <RowsWait rows={6}/>
        : isError ? <Failed retry={() => void refetch()}>Customers could not load.</Failed>
        : !customers.length ? <Blank icon={Users} title="No customers yet" action={{ label: "Create payment link", href: "/dashboard/payment-links#new" }}>People appear here once they pay with an email address. You are looking at {testMode ? "test" : "live"} payments; switch the mode above to see the others.</Blank>
        : !shown.length ? <Blank title="No customers match">Clear the search to see them all.</Blank>
        : <div className="sheet"><Table>
          <TableHeader><TableRow><TableHead>Customer</TableHead><TableHead className="text-right">Paid in total</TableHead><TableHead>Payments</TableHead><TableHead className="text-right">Last payment</TableHead></TableRow></TableHeader>
          <TableBody>{shown.map(customer => <TableRow key={customer.email}>
            <TableCell><span className="flex items-center gap-3"><span className="initial" aria-hidden="true">{customer.email[0]}</span><span className="truncate font-medium">{customer.email}</span></span></TableCell>
            <TableCell data-end="true" className="text-right">{Object.keys(customer.spent).length ? Object.entries(customer.spent).map(([currency, sum]) => <span key={currency} className="block"><Amount value={sum} currency={currency}/></span>) : <span className="text-[var(--text-3)]">Nothing yet</span>}</TableCell>
            <TableCell className="text-[var(--text-2)]">{customer.paymentCount} payment{customer.paymentCount === 1 ? "" : "s"}</TableCell>
            <TableCell data-end="true" className="text-right text-[var(--text-2)]">{customer.lastPayment?.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</TableCell>
          </TableRow>)}</TableBody>
        </Table></div>}
    </Pane>

    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a test customer</DialogTitle>
          <DialogDescription>Creates a 0.01 USDC test payment under their name.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="form">
            <FormField control={form.control} name="email" render={({ field }) => <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl><Input type="email" placeholder="customer@example.com" {...field}/></FormControl>
              <FormMessage/>
            </FormItem>}/>
            <FormField control={form.control} name="name" render={({ field }) => <FormItem>
              <FormLabel>Name (optional)</FormLabel>
              <FormControl><Input placeholder="Company or person" {...field}/></FormControl>
              <FormMessage/>
            </FormItem>}/>
            <div className="dlg-foot">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createCustomerMutation.isPending}>{createCustomerMutation.isPending ? "Adding…" : "Add customer"}</Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  </Page>;
}
