import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, ReceiptText, Users } from "lucide-react";
import { Page } from "@/components/desk/Page";
import { Amount, Blank, Failed, Pane, RowsWait, Status } from "@/components/desk/parts";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiRequest } from "@/lib/queryClient";

export const day = (value: string) => new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function useAdminList<Row>(url: string, enabled = true) {
  return useQuery<Row[]>({ queryKey: [url], queryFn: async () => (await apiRequest("GET", url)).json(), enabled });
}

export interface Merchant { id: string; name: string; email: string | null; createdAt: string; active: boolean }
interface Payment { id: string; amount: string; currency: string; status: string; createdAt: string }
interface NameChange { id: string; merchantId: string | null; currentName: string | null; requestedName: string; status: string; createdAt: string }

export function AdminMerchants() {
  const { data = [], isLoading, isError, refetch } = useAdminList<Merchant>("/api/admin/merchants");
  const [search, setSearch] = useState("");
  const wanted = search.trim().toLowerCase();
  const shown = data.filter(merchant => !wanted || `${merchant.name} ${merchant.email ?? ""} ${merchant.id}`.toLowerCase().includes(wanted));
  return <Page title="Merchants" subtitle={data.length ? `${data.length} ${data.length === 1 ? "account" : "accounts"}` : undefined}
    actions={data.length > 0 && <Input type="search" aria-label="Search merchants" placeholder="Search by name or email" className="w-full sm:w-72" value={search} onChange={event => setSearch(event.target.value)}/>}>
    <Pane flush>{isLoading ? <RowsWait/> : isError ? <Failed retry={() => void refetch()}>Merchants could not load.</Failed>
      : !shown.length ? <Blank icon={Users} title={wanted ? "No match" : "No merchants yet"}/>
      : <div className="sheet"><Table>
        <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Joined</TableHead></TableRow></TableHeader>
        <TableBody>{shown.map(merchant => <TableRow key={merchant.id}>
          <TableCell className="font-medium">{merchant.name}</TableCell>
          <TableCell data-full="true" className="text-[var(--text-2)]">{merchant.email || "No email"}</TableCell>
          <TableCell><Status value={merchant.active ? "active" : "inactive"}/></TableCell>
          <TableCell data-end="true" className="text-right text-[var(--text-2)]">{day(merchant.createdAt)}</TableCell>
        </TableRow>)}</TableBody>
      </Table></div>}</Pane>
  </Page>;
}

export function AdminPayments() {
  const { data = [], isLoading, isError, refetch } = useAdminList<Payment>("/api/admin/payments");
  return <Page title="Payments" subtitle={data.length ? data.length > 20 ? `The latest 20 of ${data.length}` : `${data.length} so far` : undefined}>
    <Pane flush>{isLoading ? <RowsWait/> : isError ? <Failed retry={() => void refetch()}>Payments could not load.</Failed>
      : !data.length ? <Blank icon={ReceiptText} title="No payments yet"/>
      : <div className="sheet"><Table>
        <TableHeader><TableRow><TableHead>Amount</TableHead><TableHead>Status</TableHead><TableHead>ID</TableHead><TableHead className="text-right">Created</TableHead></TableRow></TableHeader>
        <TableBody>{data.slice(0, 20).map(payment => <TableRow key={payment.id}>
          <TableCell className="font-medium"><Amount value={payment.amount} currency={payment.currency}/></TableCell>
          <TableCell data-end="true"><Status value={payment.status}/></TableCell>
          <TableCell><code title={payment.id}>{payment.id.slice(0, 8)}</code></TableCell>
          <TableCell data-end="true" className="text-right text-[var(--text-2)]">{day(payment.createdAt)}</TableCell>
        </TableRow>)}</TableBody>
      </Table></div>}</Pane>
  </Page>;
}

export function AdminNameChanges() {
  const { data = [], isLoading, isError, refetch } = useAdminList<NameChange>("/api/admin/change-requests");
  return <Page title="Name changes">
    <Pane flush>{isLoading ? <RowsWait/> : isError ? <Failed retry={() => void refetch()}>Requests could not load.</Failed>
      : !data.length ? <Blank icon={BadgeCheck} title="Nothing to review">Requests to change a business name show up here.</Blank>
      : <div className="sheet"><Table>
        <TableHeader><TableRow><TableHead>New name</TableHead><TableHead>Current name</TableHead><TableHead>Status</TableHead><TableHead>Merchant</TableHead><TableHead className="text-right">Requested</TableHead></TableRow></TableHeader>
        <TableBody>{data.map(request => <TableRow key={request.id}>
          <TableCell className="font-medium">{request.requestedName}</TableCell>
          <TableCell data-full="true" data-label="Now" className="text-[var(--text-2)]">{request.currentName || "None"}</TableCell>
          <TableCell><Status value={request.status}/></TableCell>
          <TableCell data-hide="true"><code>{request.merchantId?.slice(0, 8)}</code></TableCell>
          <TableCell data-end="true" className="text-right text-[var(--text-2)]">{day(request.createdAt)}</TableCell>
        </TableRow>)}</TableBody>
      </Table></div>}</Pane>
  </Page>;
}
