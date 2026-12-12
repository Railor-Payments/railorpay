
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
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
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Loader2, Settings, Edit, Save } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";

interface GlobalConfig {
    id: string;
    key: string;
    value: string;
    description: string | null;
    updatedAt: string;
    updatedBy: string | null;
}

export function AdminConfig() {
    const { toast } = useToast();
    const queryClient = useQueryClient();
    const [editingConfig, setEditingConfig] = useState<GlobalConfig | null>(null);
    const [editValue, setEditValue] = useState("");
    const [editDescription, setEditDescription] = useState("");
    const [open, setOpen] = useState(false);

    const { data: configs, isLoading } = useQuery<GlobalConfig[]>({
        queryKey: ["/api/admin/config"],
        queryFn: async () => {
            const response = await apiRequest("GET", "/api/admin/config");
            if (!response.ok) throw new Error("Failed to fetch config");
            return await response.json();
        },
    });

    const updateMutation = useMutation({
        mutationFn: async () => {
            if (!editingConfig) return;
            const response = await apiRequest("PUT", `/api/admin/config/${editingConfig.key}`, {
                value: editValue,
                description: editDescription,
            });
            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || "Failed to update config");
            }
            return await response.json();
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["/api/admin/config"] });
            toast({
                title: "Configuration updated",
                description: "System setting has been successfully updated",
            });
            setOpen(false);
            setEditingConfig(null);
        },
        onError: (error: Error) => {
            toast({
                title: "Failed to update",
                description: error.message,
                variant: "destructive",
            });
        },
    });

    const handleEdit = (config: GlobalConfig) => {
        setEditingConfig(config);
        setEditValue(config.value);
        setEditDescription(config.description || "");
        setOpen(true);
    };

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight">System Configuration</h2>
                    <p className="text-muted-foreground">Manage global system settings and parameters</p>
                </div>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Settings className="h-5 w-5" />
                        Global Settings
                    </CardTitle>
                    <CardDescription>
                        Core configuration values that affect system behavior
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                        <div className="flex items-center justify-center py-8">
                            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                        </div>
                    ) : configs && configs.length > 0 ? (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Key</TableHead>
                                    <TableHead>Value</TableHead>
                                    <TableHead>Description</TableHead>
                                    <TableHead>Last Updated</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {configs.map((config) => (
                                    <TableRow key={config.id}>
                                        <TableCell className="font-mono font-medium">{config.key}</TableCell>
                                        <TableCell className="max-w-[300px] truncate" title={config.value}>
                                            {config.value}
                                        </TableCell>
                                        <TableCell className="text-muted-foreground">{config.description || "-"}</TableCell>
                                        <TableCell className="text-sm text-muted-foreground">
                                            {new Date(config.updatedAt).toLocaleDateString()}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button variant="ghost" size="sm" onClick={() => handleEdit(config)}>
                                                <Edit className="h-4 w-4 mr-2" />
                                                Edit
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    ) : (
                        <div className="text-center py-12 text-muted-foreground">
                            <p>No configuration settings found</p>
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Edit Configuration</DialogTitle>
                        <DialogDescription>
                            Update the value for <span className="font-mono font-bold text-primary">{editingConfig?.key}</span>
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <Label>Value</Label>
                            <Textarea
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                rows={4}
                                className="font-mono text-sm"
                            />
                        </div>

                        <div className="space-y-2">
                            <Label>Description</Label>
                            <Input
                                value={editDescription}
                                onChange={(e) => setEditDescription(e.target.value)}
                            />
                        </div>
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                        <Button onClick={() => updateMutation.mutate()} disabled={updateMutation.isPending}>
                            {updateMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Save Changes
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
