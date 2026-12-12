
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { apiRequest } from "@/lib/queryClient";
import { Loader2, FileText, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";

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
    const queryClient = useQueryClient();

    const { data: logs, isLoading } = useQuery<AuditLog[]>({
        queryKey: ["/api/admin/audit-logs"],
        queryFn: async () => {
            const response = await apiRequest("GET", "/api/admin/audit-logs?limit=50");
            if (!response.ok) throw new Error("Failed to fetch audit logs");
            return await response.json();
        },
    });

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight">Audit Logs</h2>
                    <p className="text-muted-foreground">View system activity and administrative actions</p>
                </div>
                <Button
                    variant="outline"
                    onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/admin/audit-logs"] })}
                >
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Refresh
                </Button>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <FileText className="h-5 w-5" />
                        System Activity
                    </CardTitle>
                    <CardDescription>
                        Chronological record of all administrative actions
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                        <div className="flex items-center justify-center py-8">
                            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                        </div>
                    ) : logs && logs.length > 0 ? (
                        <div className="rounded-md border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Time</TableHead>
                                        <TableHead>Action</TableHead>
                                        <TableHead>Entity</TableHead>
                                        <TableHead>Admin ID</TableHead>
                                        <TableHead>Details</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {logs.map((log) => (
                                        <TableRow key={log.id}>
                                            <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                                                {new Date(log.createdAt).toLocaleString()}
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="outline" className="font-mono">
                                                    {log.action}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-sm">
                                                <span className="text-muted-foreground">{log.entityType}:</span> {log.entityId?.substring(0, 8)}...
                                            </TableCell>
                                            <TableCell className="text-xs font-mono text-muted-foreground">
                                                {log.adminId.substring(0, 8)}...
                                            </TableCell>
                                            <TableCell className="text-xs text-muted-foreground max-w-[300px] truncate" title={log.metadata || ""}>
                                                {log.metadata ? log.metadata : "-"}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    ) : (
                        <div className="text-center py-12 text-muted-foreground">
                            <p>No audit logs found</p>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
