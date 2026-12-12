/**
 * Admin Email Controls Component
 * Manages platform-level email settings and merchant email controls
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Mail, AlertCircle, CheckCircle, XCircle, Loader2, RefreshCw, Users } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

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

export function AdminEmailControls() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [limit, setLimit] = useState<string>("");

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

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "sent":
        return <Badge variant="default" className="bg-green-500/20 text-green-500 border-green-500/30">Sent</Badge>;
      case "failed":
        return <Badge variant="destructive">Failed</Badge>;
      case "skipped":
        return <Badge variant="secondary">Skipped</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const monthlyUsagePercent = stats
    ? Math.round((stats.monthlySent / stats.monthlyLimit) * 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Global Email Toggle */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="w-5 h-5" />
            Global Email Settings
          </CardTitle>
          <CardDescription>
            Control platform-wide email sending. When disabled, no emails will be sent.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="global-email-toggle" className="text-base font-medium">
                Enable Email Sending
              </Label>
              <p className="text-sm text-muted-foreground">
                Master switch for all email notifications
              </p>
            </div>
            <Switch
              id="global-email-toggle"
              checked={config?.emailGloballyEnabled ?? false}
              onCheckedChange={handleToggle}
              disabled={configLoading || toggleMutation.isPending}
            />
          </div>
          {!config?.emailGloballyEnabled && (
            <div className="p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-lg">
              <div className="flex items-center gap-2 text-sm text-yellow-700 dark:text-yellow-400">
                <AlertCircle className="w-4 h-4" />
                <span>Email sending is currently disabled. No emails will be sent.</span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Email Usage Statistics */}
      <Card>
        <CardHeader>
          <CardTitle>Email Usage Statistics</CardTitle>
          <CardDescription>Platform-wide email sending metrics</CardDescription>
        </CardHeader>
        <CardContent>
          {statsLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          ) : stats ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Total Sent (Lifetime)</p>
                  <p className="text-2xl font-bold">{stats.totalSent.toLocaleString()}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Sent Today</p>
                  <p className="text-2xl font-bold">{stats.dailySent.toLocaleString()}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Sent This Month</p>
                  <p className="text-2xl font-bold">{stats.monthlySent.toLocaleString()}</p>
                </div>
              </div>
              
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Monthly Limit</span>
                  <span className="font-medium">
                    {stats.monthlySent.toLocaleString()} / {stats.monthlyLimit.toLocaleString()}
                  </span>
                </div>
                <div className="w-full bg-muted rounded-full h-2">
                  <div
                    className={`h-2 rounded-full transition-all ${
                      monthlyUsagePercent >= 90
                        ? "bg-red-500"
                        : monthlyUsagePercent >= 75
                        ? "bg-yellow-500"
                        : "bg-green-500"
                    }`}
                    style={{ width: `${Math.min(monthlyUsagePercent, 100)}%` }}
                  />
                </div>
                {monthlyUsagePercent >= 90 && (
                  <p className="text-xs text-red-500">
                    Warning: Approaching monthly limit
                  </p>
                )}
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No statistics available</p>
          )}
        </CardContent>
      </Card>

      {/* Recent Email Logs */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Recent Email Logs</CardTitle>
              <CardDescription>Last 50 email attempts</CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/admin/email/logs"] })}
            >
              <RefreshCw className="w-4 h-4 mr-2" />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {logsLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          ) : logsData && logsData.logs.length > 0 ? (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>Event</TableHead>
                    <TableHead>To</TableHead>
                    <TableHead>Provider</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Reason</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logsData.logs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(log.createdAt).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-sm font-mono">
                        {log.eventType}
                      </TableCell>
                      <TableCell className="text-sm">{log.to}</TableCell>
                      <TableCell className="text-sm">{log.provider}</TableCell>
                      <TableCell>{getStatusBadge(log.status)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {log.reason || "-"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-8">
              No email logs yet
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
