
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
import { Loader2, ShieldAlert, Trash2, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface BlocklistEntry {
    id: string;
    type: "wallet" | "merchant" | "email";
    value: string;
    reason: string | null;
    createdAt: string;
    blockedBy: string | null;
}

export function AdminBlocklist() {
    const { toast } = useToast();
    const queryClient = useQueryClient();
    const [open, setOpen] = useState(false);
    const [newType, setNewType] = useState<"wallet" | "merchant" | "email">("wallet");
    const [newValue, setNewValue] = useState("");
    const [newReason, setNewReason] = useState("");

    const { data: bEntries, isLoading } = useQuery<BlocklistEntry[]>({
        queryKey: ["/api/admin/blocklist"],
        queryFn: async () => {
            const response = await apiRequest("GET", "/api/admin/blocklist");
            if (!response.ok) throw new Error("Failed to fetch blocklist");
            return await response.json();
        },
    });

    const addMutation = useMutation({
        mutationFn: async () => {
            const response = await apiRequest("POST", "/api/admin/blocklist", {
                type: newType,
                value: newValue,
                reason: newReason
            });
            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || "Failed to add to blocklist");
            }
            return await response.json();
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["/api/admin/blocklist"] });
            toast({
                title: "Added to blocklist",
                description: `${newValue} has been blocked`,
            });
            setOpen(false);
            setNewValue("");
            setNewReason("");
        },
        onError: (error: Error) => {
            toast({
                title: "Failed to block",
                description: error.message,
                variant: "destructive",
            });
        }
    });

    const deleteMutation = useMutation({
        mutationFn: async (id: string) => {
            const response = await apiRequest("DELETE", `/api/admin/blocklist/${id}`);
            if (!response.ok) {
                throw new Error("Failed to remove from blocklist");
            }
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["/api/admin/blocklist"] });
            toast({
                title: "Removed from blocklist",
            });
        },
        onError: (error: Error) => {
            toast({
                title: "Failed to remove",
                description: error.message,
                variant: "destructive",
            });
        }
    });

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight">Blocklist Management</h2>
                    <p className="text-muted-foreground">Manage blocked wallets, merchants, and emails</p>
                </div>
                <Button onClick={() => setOpen(true)}>
                    <Plus className="mr-2 h-4 w-4" />
                    Add Entry
                </Button>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <ShieldAlert className="h-5 w-5 text-red-500" />
                        Blocked Entities
                    </CardTitle>
                    <CardDescription>
                        Entities listed here are prevented from accessing or using the platform
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                        <div className="flex items-center justify-center py-8">
                            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                        </div>
                    ) : bEntries && bEntries.length > 0 ? (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Type</TableHead>
                                    <TableHead>Value</TableHead>
                                    <TableHead>Reason</TableHead>
                                    <TableHead>Date Added</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {bEntries.map((entry) => (
                                    <TableRow key={entry.id}>
                                        <TableCell>
                                            <Badge variant="outline" className={
                                                entry.type === 'wallet' ? 'border-yellow-500 text-yellow-500' :
                                                    entry.type === 'merchant' ? 'border-purple-500 text-purple-500' :
                                                        'border-blue-500 text-blue-500'
                                            }>
                                                {entry.type}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="font-mono text-sm">{entry.value}</TableCell>
                                        <TableCell className="text-muted-foreground">{entry.reason || "-"}</TableCell>
                                        <TableCell className="text-sm text-muted-foreground">
                                            {new Date(entry.createdAt).toLocaleDateString()}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="text-red-500 hover:text-red-600 hover:bg-red-50"
                                                onClick={() => deleteMutation.mutate(entry.id)}
                                                disabled={deleteMutation.isPending}
                                            >
                                                <Trash2 className="h-4 w-4 mr-2" />
                                                Remove
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    ) : (
                        <div className="text-center py-12 text-muted-foreground">
                            <p>No blocked entities found</p>
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Add to Blocklist</DialogTitle>
                        <DialogDescription>
                            Block a wallet, merchant ID, or email address from the platform.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <Label>Type</Label>
                            <Select value={newType} onValueChange={(v: any) => setNewType(v)}>
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="wallet">Wallet Address</SelectItem>
                                    <SelectItem value="merchant">Merchant ID</SelectItem>
                                    <SelectItem value="email">Email Address</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label>Value</Label>
                            <Input
                                value={newValue}
                                onChange={(e) => setNewValue(e.target.value)}
                                placeholder={newType === 'wallet' ? '0x...' : newType === 'email' ? 'user@example.com' : 'Merchant ID'}
                            />
                        </div>

                        <div className="space-y-2">
                            <Label>Reason (Optional)</Label>
                            <Input
                                value={newReason}
                                onChange={(e) => setNewReason(e.target.value)}
                                placeholder="Why is this entity being blocked?"
                            />
                        </div>
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                        <Button
                            variant="destructive"
                            onClick={() => addMutation.mutate()}
                            disabled={addMutation.isPending || !newValue}
                        >
                            {addMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Block Entity
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
