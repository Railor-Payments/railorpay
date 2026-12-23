import { useQuery } from "@tanstack/react-query";
import { RefreshCw, ScrollText } from "lucide-react";
import { Page } from "@/components/desk/Page";
import { Blank, Failed, Pane, RowsWait } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiRequest } from "@/lib/queryClient";

interface AuditLog {
    id: string;
    adminId: string;
    action: string;
    entityType: string;
    entityId: string | null;
    metadata: string | null;
    createdAt: string;
    ipAddress: string | null;
    userAgent: string | null;
}

export function AdminAuditLogs() {
  const { data: logs = [], isLoading, isError, isFetching, refetch } = useQuery<AuditLog[]>({
    queryKey: ["/api/admin/audit-logs"],
    queryFn: async () => (await apiRequest("GET", "/api/admin/audit-logs?limit=50")).json(),
  });
  return <Page title="Audit log" subtitle="The last 50 admin actions." actions={<Button variant="outline" disabled={isFetching} onClick={() => void refetch()}><RefreshCw className={isFetching ? "animate-spin" : ""}/>Refresh</Button>}>
    <Pane flush>{isLoading ? <RowsWait/> : isError ? <Failed retry={() => void refetch()}>The log could not load.</Failed>
      : !logs.length ? <Blank icon={ScrollText} title="No actions yet"/>
      : <div className="sheet"><Table>
        <TableHeader><TableRow><TableHead>Action</TableHead><TableHead>On</TableHead><TableHead>Details</TableHead><TableHead>Admin</TableHead><TableHead className="text-right">Time</TableHead></TableRow></TableHeader>
        <TableBody>{logs.map(log => <TableRow key={log.id}>
          <TableCell><code className="!text-[var(--text)]">{log.action}</code></TableCell>
          <TableCell className="text-[var(--text-2)]">{log.entityType}{log.entityId && <> <code>{log.entityId.substring(0, 8)}</code></>}</TableCell>
          <TableCell data-full="true" className="max-w-[340px] truncate text-[var(--text-3)]" title={log.metadata || ""}>{log.metadata}</TableCell>
          <TableCell data-hide="true"><code>{log.adminId.substring(0, 8)}</code></TableCell>
          <TableCell data-end="true" className="whitespace-nowrap text-right text-[var(--text-2)]">{new Date(log.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</TableCell>
        </TableRow>)}</TableBody>
      </Table></div>}</Pane>
  </Page>;
}
