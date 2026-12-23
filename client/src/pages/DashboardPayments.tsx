import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import type { Payment } from "@shared/schema";
import { PaymentsTable } from "@/components/PaymentsTable";
import { Page } from "@/components/desk/Page";
import { Failed, Pane } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { exportPaymentsToCSV } from "@/lib/csvExport";
import { useTestMode } from "@/hooks/useTestMode";

const filters = [["all", "All"], ["confirmed", "Paid"], ["pending", "Pending"], ["created", "Open"], ["failed", "Failed"]] as const;

export default function DashboardPayments() {
  const { testMode } = useTestMode();
  const [status, setStatus] = useState<string>("all");
  const [search, setSearch] = useState("");
  const { data: payments = [], isLoading, isError, refetch } = useQuery<Payment[]>({
    queryKey: ["/api/payments"],
    staleTime: 30 * 1000, // 30 seconds
    gcTime: 5 * 60 * 1000, // 5 minutes
  });

  const inMode = payments.filter(p => p.isTest === testMode || p.isTest === undefined);
  const shown = status === "all" ? inMode : inMode.filter(p => p.status === status);

  return <Page title="Transactions" search={search} onSearch={setSearch} searchLabel="Search payments"
    actions={<Button variant="outline" onClick={() => exportPaymentsToCSV(shown)} disabled={!shown.length}><Download/>Export CSV</Button>}>
    <div className="chips" role="group" aria-label="Filter by status">{filters.map(([value, label]) =>
      <button type="button" key={value} aria-pressed={status === value} onClick={() => setStatus(value)}>{label}{!isLoading && <span className="ml-2 opacity-80">{value === "all" ? inMode.length : inMode.filter(p => p.status === value).length}</span>}</button>)}</div>
    <Pane flush>
      {isError ? <Failed retry={() => void refetch()}>Payments could not load.</Failed> : <PaymentsTable payments={shown} loading={isLoading} search={search}/>}
    </Pane>
  </Page>;
}
