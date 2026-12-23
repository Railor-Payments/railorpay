import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Mail, RefreshCw } from "lucide-react";
import { Page } from "@/components/desk/Page";
import { Blank, Figures, Pane, Roll, RowsWait, Status } from "@/components/desk/parts";
import { Track } from "@/components/rail/Track";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface EmailConfig {
  id: string;
  emailGloballyEnabled: boolean;
  emailTotalSentCount: number;
  emailDailySentCount: number;
  emailMonthlySentCount: number;
  emailHardLimitMonthly: number;
  lastDailyReset: string | null;
  lastMonthlyReset: string | null;
}

interface EmailStats {
  totalSent: number;
  dailySent: number;
  monthlySent: number;
  monthlyLimit: number;
  globallyEnabled: boolean;
  lastDailyReset: string | null;
  lastMonthlyReset: string | null;
}

interface EmailLog {
  id: string;
  merchantId: string | null;
  eventType: string;
  to: string;
  provider: string;
  status: "sent" | "failed" | "skipped";
  reason: string | null;
  createdAt: string;
}

const whole = (value: number) => Math.round(value).toLocaleString("en-US");

export function AdminEmailControls() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch email config
  const { data: config, isLoading: configLoading } = useQuery<EmailConfig>({
    queryKey: ["/api/admin/email/config"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/admin/email/config");
      return await response.json();
    },
  });

  // Fetch email stats
  const { data: stats, isLoading: statsLoading } = useQuery<EmailStats>({
    queryKey: ["/api/admin/email/stats"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/admin/email/stats");
      return await response.json();
    },
    refetchInterval: 30000, // Refetch every 30 seconds
  });

  // Fetch email logs
  const { data: logsData, isLoading: logsLoading } = useQuery<{
    logs: EmailLog[];
    total: number;
    limit: number;
    offset: number;
  }>({
    queryKey: ["/api/admin/email/logs"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/admin/email/logs?limit=50");
      return await response.json();
    },
    refetchInterval: 10000, // Refetch every 10 seconds
  });

  // Toggle global email
  const toggleMutation = useMutation({
    mutationFn: async (enabled: boolean) => {
      const response = await apiRequest("POST", "/api/admin/email/toggle", { enabled });
      return await response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/email/config"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/email/stats"] });
      toast({
        title: "Success",
        description: `Email sending ${config?.emailGloballyEnabled ? "disabled" : "enabled"}`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to toggle email",
        variant: "destructive",
      });
    },
  });

  const handleToggle = () => {
    if (config) {
      toggleMutation.mutate(!config.emailGloballyEnabled);
    }
  };

  const share = stats?.monthlyLimit ? stats.monthlySent / stats.monthlyLimit : 0;
  const logs = logsData?.logs ?? [];
  return <Page title="Email">
    <Pane><label className="switch-line" htmlFor="global-email-toggle">
      <span><b>{config && !config.emailGloballyEnabled ? "Email is off" : "Send email"}</b><small>{config && !config.emailGloballyEnabled ? "No merchant or customer gets any email." : "Turn this off to stop every email from Railor Pay."}</small></span>
      <Switch id="global-email-toggle" checked={config?.emailGloballyEnabled ?? false} onCheckedChange={handleToggle} disabled={configLoading || toggleMutation.isPending}/>
    </label></Pane>
    {statsLoading ? <Pane flush><RowsWait rows={1}/></Pane> : stats ? <>
      <Figures items={[
        { label: "Today", value: <Roll value={stats.dailySent} format={whole}/> },
        { label: "This month", value: <Roll value={stats.monthlySent} format={whole}/> },
        { label: "All time", value: <Roll value={stats.totalSent} format={whole}/> },
      ]}/>
      <Pane title="Monthly limit" action={<span className="text-[.9375rem] text-[var(--text-2)]">{whole(stats.monthlySent)} of {whole(stats.monthlyLimit)}</span>}>
        <Track wide count={48} filled={Math.min(1, share) * 48} state={share >= .9 ? "bad" : undefined}/>
        {share >= .9 && <p className="wrong mt-3">Almost at the monthly limit.</p>}
      </Pane>
    </> : <Pane><p className="hint">No figures yet.</p></Pane>}
    <Pane title="Last 50 emails" flush action={<Button variant="outline" size="sm" onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/admin/email/logs"] })}><RefreshCw/>Refresh</Button>}>
      {logsLoading ? <RowsWait/> : !logs.length ? <Blank icon={Mail} title="No emails yet"/>
        : <div className="sheet"><Table>
          <TableHeader><TableRow><TableHead>To</TableHead><TableHead>Event</TableHead><TableHead>Result</TableHead><TableHead>Provider</TableHead><TableHead className="text-right">Time</TableHead></TableRow></TableHeader>
          <TableBody>{logs.map(log => <TableRow key={log.id}>
            <TableCell className="break-all">{log.to}</TableCell>
            <TableCell><code>{log.eventType}</code></TableCell>
            <TableCell data-full="true"><Status value={log.status}/>{log.reason && <small className="mt-1 block text-sm text-[var(--text-3)]">{log.reason}</small>}</TableCell>
            <TableCell data-hide="true" className="text-[var(--text-2)]">{log.provider}</TableCell>
            <TableCell className="whitespace-nowrap text-right text-[var(--text-2)] max-md:!text-left">{new Date(log.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</TableCell>
          </TableRow>)}</TableBody>
        </Table></div>}
    </Pane>
  </Page>;
}
