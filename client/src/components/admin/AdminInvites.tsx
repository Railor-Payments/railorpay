import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    CardDescription
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Dialog,
    DialogContent,
    DialogDescription,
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
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
    Loader2,
    Plus,
    Copy,
    CheckCircle2,
    Users,
    Clock,
    CheckCircle
} from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";

interface InviteCode {
    id: string;
    type: "ADMIN_BOOTSTRAP" | "ADMIN_GENERATED" | "USER_GENERATED" | "MASTER";
    code: string | null;
    createdByUserId: string | null;
    createdByAdminId: string | null;
    usedByUserId: string | null;
    walletAddressUsed: string | null;
    usageCount: number;
    maxUsages: number | null;
    expiresAt: string | null;
    usedAt: string | null;
    createdAt: string;
    status: "used" | "expired" | "unused" | "active";
}

interface InviteStats {
    total: number;
    unused: number;
    used: number;
    expired: number;
}

export function AdminInvites() {
    const { toast } = useToast();
    const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
    const [inviteType, setInviteType] = useState<"ADMIN_BOOTSTRAP" | "ADMIN_GENERATED" | "MASTER">("ADMIN_GENERATED");
    const [generationMode, setGenerationMode] = useState<"auto" | "custom">("auto");
    const [expiresInHours, setExpiresInHours] = useState<string>("24");
    const [count, setCount] = useState<string>("1");
    const [customCode, setCustomCode] = useState<string>("");
    const [maxUsages, setMaxUsages] = useState<string>(""); // Empty = unlimited
    const [copiedCode, setCopiedCode] = useState<string | null>(null);
    const [generatedInvites, setGeneratedInvites] = useState<any[]>([]);

    // Fetch invites
    const { data: invitesResponse, isLoading: invitesLoading, refetch: refetchInvites } = useQuery({
        queryKey: ["/api/admin/invites"],
        queryFn: async () => {
            const response = await apiRequest("GET", "/api/admin/invites");
            if (!response.ok) throw new Error("Failed to fetch invites");
            return await response.json();
        },
    });

    const invites: InviteCode[] = invitesResponse?.invites || [];

    // Fetch stats separately or derive from invites (API endpoint exists)
    const { data: stats } = useQuery<InviteStats>({
        queryKey: ["/api/admin/invites/stats"],
        queryFn: async () => {
            const response = await apiRequest("GET", "/api/admin/invites/stats");
            if (!response.ok) throw new Error("Failed to fetch stats");
            return await response.json();
        },
    });

    const generateMutation = useMutation({
        mutationFn: async () => {
            const payload: any = {
                type: inviteType,
                expiresInHours: expiresInHours ? parseInt(expiresInHours) : undefined,
            };

            if (generationMode === "custom") {
                if (!customCode || customCode.length < 4) {
                    throw new Error("Custom code must be at least 4 characters");
                }
                payload.code = customCode;
                payload.count = 1;
            } else {
                payload.count = parseInt(count) || 1;
            }

            // Add maxUsages for MASTER codes
            if (inviteType === "MASTER" && maxUsages) {
                payload.maxUsages = parseInt(maxUsages);
            }

            const response = await apiRequest("POST", "/api/admin/invites/generate", payload);
            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || "Failed to generate invites");
            }
            return await response.json();
        },
        onSuccess: (data) => {
            setGeneratedInvites(data.invites || []);
            refetchInvites();
            toast({
                title: "Invites generated",
                description: `Successfully generated ${data.count} invite(s)`,
            });
            // Reset form
            setCustomCode("");
            setMaxUsages("");
        },
        onError: (error: Error) => {
            toast({
                title: "Failed to generate",
                description: error.message,
                variant: "destructive",
            });
        },
    });

    const expireMutation = useMutation({
        mutationFn: async (id: string) => {
            const response = await apiRequest("POST", `/api/admin/invites/${id}/expire`, {});
            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || "Failed to expire invite");
            }
            return await response.json();
        },
        onSuccess: () => {
            refetchInvites();
            toast({
                title: "Invite expired",
                description: "The invite code has been expired",
            });
        },
        onError: (error: Error) => {
            toast({
                title: "Failed to expire",
                description: error.message,
                variant: "destructive",
            });
        },
    });

    const deleteMutation = useMutation({
        mutationFn: async (id: string) => {
            const response = await fetch(`/api/admin/invites/${id}`, {
                method: "DELETE",
                credentials: "include",
            });
            if (!response.ok) {
                const errorText = await response.text();
                let errorMessage = "Failed to delete invite";
                try {
                    const errorJson = JSON.parse(errorText);
                    errorMessage = errorJson.error || errorMessage;
                } catch {
                    // Response wasn't JSON
                }
                throw new Error(errorMessage);
            }
            const text = await response.text();
            return text ? JSON.parse(text) : { success: true };
        },
        onSuccess: () => {
            refetchInvites();
            toast({
                title: "Invite deleted",
                description: "The invite code has been deleted. You can now create a new one with the same name.",
            });
        },
        onError: (error: Error) => {
            toast({
                title: "Failed to delete",
                description: error.message,
                variant: "destructive",
            });
        },
    });

    const handleCopy = (text: string) => {
        navigator.clipboard.writeText(text);
        setCopiedCode(text);
        setTimeout(() => setCopiedCode(null), 2000);
        toast({
            title: "Copied",
            description: "Code copied to clipboard",
        });
    };

    const getStatusBadge = (status: string) => {
        switch (status) {
            case "used":
                return <Badge variant="secondary" className="bg-green-500/10 text-green-500 border-green-500/20 hover:bg-green-500/20">Used</Badge>;
            case "expired":
                return <Badge variant="secondary" className="bg-muted text-muted-foreground hover:bg-muted">Expired</Badge>;
            default:
                return <Badge variant="outline" className="border-primary/20 text-primary hover:bg-primary/5">Active</Badge>;
        }
    };

    return (
        <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight">Invite Codes</h2>
                    <p className="text-muted-foreground">Manage system access and track invite usage</p>
                </div>
                <Dialog open={generateDialogOpen} onOpenChange={setGenerateDialogOpen}>
                    <DialogTrigger asChild>
                        <Button className="gap-2">
                            <Plus className="w-4 h-4" />
                            Generate Invite
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                            <DialogTitle>Generate New Invites</DialogTitle>
                            <DialogDescription>
                                Create invite codes for new users or administrators.
                            </DialogDescription>
                        </DialogHeader>

                        {generatedInvites.length > 0 ? (
                            <div className="space-y-4 py-4">
                                <div className="p-4 bg-muted/50 rounded-lg space-y-3 max-h-[300px] overflow-y-auto border">
                                    {generatedInvites.map((invite, idx) => {
                                        const inviteLink = invite.inviteLink || `https://pay.railor.xyz/${invite.code}`;
                                        return (
                                            <div key={idx} className="flex items-center justify-between p-2 bg-background rounded-md border text-sm">
                                                <code className="font-mono font-bold text-primary truncate max-w-[280px]">{inviteLink}</code>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-8 w-8 p-0 flex-shrink-0"
                                                    onClick={() => handleCopy(inviteLink)}
                                                >
                                                    {copiedCode === inviteLink ? (
                                                        <CheckCircle2 className="w-4 h-4 text-green-500" />
                                                    ) : (
                                                        <Copy className="w-4 h-4" />
                                                    )}
                                                </Button>
                                            </div>
                                        );
                                    })}
                                </div>
                                <Button
                                    variant="outline"
                                    className="w-full"
                                    onClick={() => {
                                        setGeneratedInvites([]);
                                        setGenerateDialogOpen(false);
                                    }}
                                >
                                    Done
                                </Button>
                            </div>
                        ) : (
                            <div className="space-y-4 py-4">
                                <div className="space-y-2">
                                    <Label>Generation Mode</Label>
                                    <Tabs value={generationMode} onValueChange={(v: any) => setGenerationMode(v)} className="w-full">
                                        <TabsList className="grid w-full grid-cols-2">
                                            <TabsTrigger value="auto">Auto-Generate</TabsTrigger>
                                            <TabsTrigger value="custom">Custom Code</TabsTrigger>
                                        </TabsList>
                                    </Tabs>
                                </div>

                                {generationMode === "custom" && (
                                    <div className="space-y-2">
                                        <Label htmlFor="customCode">Custom Code</Label>
                                        <Input
                                            id="customCode"
                                            placeholder="e.g. ARCPAY2024"
                                            value={customCode}
                                            onChange={(e) => setCustomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                                            className="font-mono uppercase"
                                            maxLength={20}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            Alphanumeric only, 4-20 characters.
                                        </p>
                                    </div>
                                )}

                                {generationMode === "auto" && (
                                    <div className="space-y-2">
                                        <Label htmlFor="count">Quantity</Label>
                                        <Input
                                            id="count"
                                            type="number"
                                            min="1"
                                            max="50"
                                            value={count}
                                            onChange={(e) => setCount(e.target.value)}
                                        />
                                    </div>
                                )}

                                <div className="space-y-2">
                                    <Label>Expiry</Label>
                                    <Select value={expiresInHours} onValueChange={setExpiresInHours}>
                                        <SelectTrigger>
                                            <SelectValue placeholder="Select expiry" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="1">1 Hour</SelectItem>
                                            <SelectItem value="24">24 Hours</SelectItem>
                                            <SelectItem value="48">48 Hours</SelectItem>
                                            <SelectItem value="168">7 Days</SelectItem>
                                            <SelectItem value="720">30 Days</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="space-y-2">
                                    <Label>Type</Label>
                                    <Select value={inviteType} onValueChange={(v: any) => setInviteType(v)}>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="ADMIN_GENERATED">One-time Use (Standard)</SelectItem>
                                            <SelectItem value="MASTER">Reusable (Master)</SelectItem>
                                            <SelectItem value="ADMIN_BOOTSTRAP">Bootstrap (Special)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    {inviteType === "MASTER" && (
                                        <p className="text-xs text-muted-foreground">
                                            Master codes can be used by multiple users.
                                        </p>
                                    )}
                                </div>

                                {inviteType === "MASTER" && (
                                    <div className="space-y-2">
                                        <Label htmlFor="maxUsages">Max Uses (optional)</Label>
                                        <Input
                                            id="maxUsages"
                                            type="number"
                                            min="1"
                                            placeholder="Unlimited"
                                            value={maxUsages}
                                            onChange={(e) => setMaxUsages(e.target.value)}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            Leave empty for unlimited uses.
                                        </p>
                                    </div>
                                )}

                                <Button
                                    onClick={() => generateMutation.mutate()}
                                    disabled={generateMutation.isPending}
                                    className="w-full"
                                >
                                    {generateMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    {generationMode === "custom" ? "Create Custom Invite" : "Generate Invites"}
                                </Button>
                            </div>
                        )}
                    </DialogContent>
                </Dialog>
            </div>

            {/* Metrics Cards */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Generated</CardTitle>
                        <Users className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{stats?.total || 0}</div>
                        <p className="text-xs text-muted-foreground">Lifetime invites</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Active & Unused</CardTitle>
                        <CheckCircle className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{stats?.unused || 0}</div>
                        <p className="text-xs text-muted-foreground">Ready to be claimed</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Claimed</CardTitle>
                        <Users className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{stats?.used || 0}</div>
                        <p className="text-xs text-muted-foreground">Successfully registered</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Expired</CardTitle>
                        <Clock className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{stats?.expired || 0}</div>
                        <p className="text-xs text-muted-foreground">Timed out</p>
                    </CardContent>
                </Card>
            </div>

            {/* Invites Table */}
            <Card>
                <CardHeader>
                    <CardTitle>Invite History</CardTitle>
                    <CardDescription>
                        A comprehensive list of all invites generated by administrators and users.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {invitesLoading ? (
                        <div className="flex items-center justify-center py-8 text-muted-foreground">
                            <Loader2 className="h-8 w-8 animate-spin" />
                        </div>
                    ) : invites.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                            <p>No invites found</p>
                        </div>
                    ) : (
                        <div className="rounded-md border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-[180px]">Invite Code</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead>Type</TableHead>
                                        <TableHead>Claimed By</TableHead>
                                        <TableHead>Created</TableHead>
                                        <TableHead>Expires</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {invites.map((invite) => (
                                        <TableRow key={invite.id}>
                                            <TableCell className="font-mono font-medium">
                                                <div className="flex items-center gap-2">
                                                    {invite.code ? (
                                                        <>
                                                            <span>{invite.code}</span>
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-4 w-4 text-muted-foreground hover:text-foreground"
                                                                onClick={() => handleCopy(invite.code!)}
                                                            >
                                                                {copiedCode === invite.code ? (
                                                                    <CheckCircle2 className="h-3 w-3 text-green-500" />
                                                                ) : (
                                                                    <Copy className="h-3 w-3" />
                                                                )}
                                                            </Button>
                                                        </>
                                                    ) : (
                                                        <span className="text-muted-foreground italic">Hidden</span>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell>{getStatusBadge(invite.status)}</TableCell>
                                            <TableCell>
                                                <span className="capitalize text-xs text-muted-foreground">
                                                    {invite.type.toLowerCase().replace('_', ' ')}
                                                </span>
                                            </TableCell>
                                            <TableCell>
                                                <span className="font-mono text-xs">
                                                    {invite.walletAddressUsed ? (
                                                        <span title={invite.walletAddressUsed}>
                                                            {invite.walletAddressUsed.slice(0, 6)}...{invite.walletAddressUsed.slice(-4)}
                                                        </span>
                                                    ) : (
                                                        "—"
                                                    )}
                                                </span>
                                            </TableCell>
                                            <TableCell className="text-xs text-muted-foreground">
                                                {new Date(invite.createdAt).toLocaleDateString()}
                                            </TableCell>
                                            <TableCell className="text-xs text-muted-foreground">
                                                {invite.expiresAt ? new Date(invite.expiresAt).toLocaleDateString() : "Never"}
                                            </TableCell>
                                            <TableCell className="text-right space-x-2">
                                                {invite.status === "unused" && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="text-amber-500 hover:text-amber-600 hover:bg-amber-500/10 h-8"
                                                        onClick={() => expireMutation.mutate(invite.id)}
                                                        disabled={expireMutation.isPending}
                                                    >
                                                        Expire
                                                    </Button>
                                                )}
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="text-red-500 hover:text-red-600 hover:bg-red-500/10 h-8"
                                                    onClick={() => {
                                                        if (confirm(`Are you sure you want to delete invite "${invite.code || invite.id}"? This cannot be undone.`)) {
                                                            deleteMutation.mutate(invite.id);
                                                        }
                                                    }}
                                                    disabled={deleteMutation.isPending}
                                                >
                                                    Delete
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
