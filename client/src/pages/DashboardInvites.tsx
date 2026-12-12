import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { GasPriceDisplay } from "@/components/GasPriceDisplay";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Copy, Loader2, Plus, CheckCircle2, XCircle, Clock, ExternalLink, Trophy, Award } from "lucide-react";
import { useLocation } from "wouter";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Progress } from "@/components/ui/progress";
import { REFERRAL_TIERS, getTierFromCount, getNextTier, getProgressToNextTier, getReferralsToNextTier } from "@/lib/referralTiers";

interface InviteCode {
  id: string;
  type: "ADMIN_BOOTSTRAP" | "ADMIN_GENERATED" | "USER_GENERATED";
  code: string; // The invite code (or masked if cleared)
  inviteLink: string | null; // The invite link if code is available
  usedAt: string | null;
  walletAddressUsed: string | null;
  expiresAt: string | null;
  createdAt: string;
  status: "unused" | "used" | "expired";
}

interface InviteQuota {
  used: number;
  remaining: number;
  weeklyAllowance: number;
}

interface InvitesResponse {
  invites: InviteCode[];
  quota: InviteQuota;
}

interface ReferralStats {
  referralCount: number;
  tier: string;
}

export default function DashboardInvites() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
  const [newInviteCode, setNewInviteCode] = useState<string | null>(null);
  const [newInviteLink, setNewInviteLink] = useState<string | null>(null);

  const { data: invitesData, isLoading } = useQuery<InvitesResponse>({
    queryKey: ["/api/invites"],
  });

  const { data: referralStats } = useQuery<ReferralStats>({
    queryKey: ["/api/referrals/stats"],
  });

  const generateMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/invites/generate", {});
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to generate invite code");
      }
      return await response.json();
    },
    onSuccess: (data) => {
      setNewInviteCode(data.code);
      setNewInviteLink(data.inviteLink);
      queryClient.invalidateQueries({ queryKey: ["/api/invites"] });
      toast({
        title: "Referral code generated",
        description: "Share it to earn Premium when people sign up.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to generate code",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleCopy = (text: string, type: "code" | "link") => {
    navigator.clipboard.writeText(text);
    setCopiedCode(text);
    setTimeout(() => setCopiedCode(null), 2000);
    toast({
      title: "Copied to clipboard",
      description: type === "code" ? "Invite code copied" : "Invite link copied",
    });
  };

  const handleGenerate = () => {
    generateMutation.mutate();
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "used":
        return <Badge variant="default" className="bg-green-500/10 text-green-500 border-green-500/20">Used</Badge>;
      case "expired":
        return <Badge variant="secondary">Expired</Badge>;
      default:
        return <Badge variant="outline">Unused</Badge>;
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "Never";
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  return (
    <SidebarProvider>
      <div className="flex h-screen w-full">
        <DashboardSidebar />
        <div className="flex flex-col flex-1 overflow-hidden">
          <header className="flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 border-b border-border bg-background flex-shrink-0" style={{ height: 'var(--app-header-height)' }}>
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <SidebarTrigger className="h-6 w-6 flex-shrink-0" />
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-semibold leading-tight truncate">Refer & Earn</h1>
              </div>
            </div>
            <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
              <GasPriceDisplay />
            </div>
          </header>

          <main className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="max-w-7xl mx-auto space-y-6">
              <Card className="border-primary/30 bg-primary/5">
                <CardContent className="pt-6">
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    <span className="font-medium text-foreground">Referral rewards:</span> When someone signs up with{" "}
                    <span className="font-medium text-foreground">your</span> code, they get{" "}
                    <span className="font-medium text-foreground">3 days of Premium free</span> and you get{" "}
                    <span className="font-medium text-foreground">1 week of Premium free</span>. Official team invite codes give the new user{" "}
                    <span className="font-medium text-foreground">1 month of Premium free</span> instead.
                  </p>
                </CardContent>
              </Card>

              {/* Referral Tier Display */}
              <div className="grid gap-4 md:grid-cols-2">
                {/* Current Tier Card */}
                <Card className="bg-gradient-to-br from-primary/5 to-primary/10 border-primary/20">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle className="flex items-center gap-2">
                          <Trophy className="w-5 h-5 text-primary" />
                          Your Referral Tier
                        </CardTitle>
                        <p className="text-sm text-muted-foreground mt-1">
                          {referralStats?.referralCount || 0} successful referrals
                        </p>
                      </div>
                      {getTierFromCount(referralStats?.referralCount || 0) && (
                        <div className="text-5xl">
                          {getTierFromCount(referralStats?.referralCount || 0)!.badge}
                        </div>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    {(() => {
                      const currentTier = getTierFromCount(referralStats?.referralCount || 0);
                      const nextTier = getNextTier(referralStats?.referralCount || 0);
                      const progress = getProgressToNextTier(referralStats?.referralCount || 0);
                      const remaining = getReferralsToNextTier(referralStats?.referralCount || 0);

                      if (!currentTier && nextTier) {
                        return (
                          <div>
                            <div className="flex justify-between text-sm mb-2">
                              <span className="text-muted-foreground">No Tier</span>
                              <span className="font-semibold">{nextTier.name}</span>
                            </div>
                            <Progress value={progress} className="h-2" />
                            <p className="text-xs text-muted-foreground mt-2">
                              {remaining} more referral{remaining !== 1 ? 's' : ''} to unlock {nextTier.badge} {nextTier.name}
                            </p>
                          </div>
                        );
                      }

                      if (currentTier && nextTier) {
                        return (
                          <div>
                            <div className="flex justify-between text-sm mb-2">
                              <span className="font-semibold">{currentTier.name}</span>
                              <span className="font-semibold">{nextTier.name}</span>
                            </div>
                            <Progress value={progress} className="h-2" />
                            <p className="text-xs text-muted-foreground mt-2">
                              {remaining} more referral{remaining !== 1 ? 's' : ''} to {nextTier.badge} {nextTier.name}
                            </p>
                          </div>
                        );
                      }

                      if (currentTier && !nextTier) {
                        return (
                          <div className="text-center py-2">
                            <Badge className="bg-gradient-to-r from-purple-600 to-purple-800 text-white">
                              Max Tier Achieved!
                            </Badge>
                            <p className="text-xs text-muted-foreground mt-2">
                              You've reached the highest tier. Keep referring to help others!
                            </p>
                          </div>
                        );
                      }

                      return (
                        <p className="text-sm text-muted-foreground text-center py-2">
                          Start referring to unlock your first tier!
                        </p>
                      );
                    })()}
                  </CardContent>
                </Card>

                {/* Tier List */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Award className="w-5 h-5" />
                      Referral Tiers
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      {REFERRAL_TIERS.map((tier) => {
                        const currentTier = getTierFromCount(referralStats?.referralCount || 0);
                        const isCurrentTier = currentTier?.name === tier.name;

                        return (
                          <div
                            key={tier.name}
                            className={`flex items-center gap-3 p-3 rounded-lg transition-all ${isCurrentTier
                                ? 'bg-primary/10 border-2 border-primary shadow-sm'
                                : 'bg-muted/30 border border-transparent'
                              }`}
                          >
                            <span className="text-2xl">{tier.badge}</span>
                            <div className="flex-1">
                              <p className="font-semibold text-sm">{tier.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {tier.minReferrals}+ referrals
                              </p>
                            </div>
                            {isCurrentTier && (
                              <Badge variant="default" className="text-xs">
                                Current
                              </Badge>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Quota Overview */}
              <div className="grid gap-4 md:grid-cols-3">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-medium">Weekly Allowance</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{invitesData?.quota.weeklyAllowance || 5}</div>
                    <p className="text-xs text-muted-foreground mt-1">Invites per week</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-medium">Used This Week</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{invitesData?.quota.used || 0}</div>
                    <p className="text-xs text-muted-foreground mt-1">Out of {invitesData?.quota.weeklyAllowance || 5}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-medium">Remaining</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{invitesData?.quota.remaining || 0}</div>
                    <p className="text-xs text-muted-foreground mt-1">Available to generate</p>
                  </CardContent>
                </Card>
              </div>

              {/* Generate Invite Dialog */}
              <div className="flex justify-between items-center">
                <div>
                  <h2 className="text-lg font-semibold">Your referral codes</h2>
                  <p className="text-sm text-muted-foreground">Share your code so new signups count toward your tier</p>
                </div>
                <Dialog open={generateDialogOpen} onOpenChange={setGenerateDialogOpen}>
                  <DialogTrigger asChild>
                    <Button
                      disabled={!invitesData || invitesData.quota.remaining <= 0}
                      className="gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      Generate code
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Generate referral code</DialogTitle>
                      <DialogDescription>
                        Create a code to share. You can generate up to 5 per week. Successful signups apply your referral rewards.
                      </DialogDescription>
                    </DialogHeader>
                    {newInviteCode ? (
                      <div className="space-y-4">
                        <div className="p-4 bg-muted rounded-lg space-y-3">
                          <div>
                            <Label className="text-xs text-muted-foreground">Invite Code</Label>
                            <div className="flex items-center gap-2 mt-1">
                              <Input
                                value={newInviteCode}
                                readOnly
                                className="font-mono text-lg"
                              />
                              <Button
                                variant="outline"
                                size="icon"
                                onClick={() => handleCopy(newInviteCode, "code")}
                              >
                                {copiedCode === newInviteCode ? (
                                  <CheckCircle2 className="w-4 h-4 text-green-500" />
                                ) : (
                                  <Copy className="w-4 h-4" />
                                )}
                              </Button>
                            </div>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Invite Link</Label>
                            <div className="flex items-center gap-2 mt-1">
                              <Input
                                value={newInviteLink || ""}
                                readOnly
                                className="font-mono text-sm"
                              />
                              <Button
                                variant="outline"
                                size="icon"
                                onClick={() => handleCopy(newInviteLink || "", "link")}
                              >
                                {copiedCode === newInviteLink ? (
                                  <CheckCircle2 className="w-4 h-4 text-green-500" />
                                ) : (
                                  <Copy className="w-4 h-4" />
                                )}
                              </Button>
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            className="flex-1"
                            onClick={() => {
                              setNewInviteCode(null);
                              setNewInviteLink(null);
                              setGenerateDialogOpen(false);
                            }}
                          >
                            Close
                          </Button>
                          <Button
                            className="flex-1"
                            onClick={() => {
                              if (newInviteLink) {
                                window.open(newInviteLink, "_blank");
                              }
                            }}
                          >
                            <ExternalLink className="w-4 h-4 mr-2" />
                            Open Link
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground text-center">
                          ⚠️ Save this code now. It will not be shown again.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <p className="text-sm text-muted-foreground">
                          You have {invitesData?.quota.remaining || 0} invites remaining this week.
                        </p>
                        <Button
                          onClick={handleGenerate}
                          disabled={generateMutation.isPending}
                          className="w-full"
                        >
                          {generateMutation.isPending ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              Generating...
                            </>
                          ) : (
                            "Generate Invite Code"
                          )}
                        </Button>
                      </div>
                    )}
                  </DialogContent>
                </Dialog>
              </div>

              {/* Invites Table */}
              <Card>
                <CardHeader>
                  <CardTitle>Referral History</CardTitle>
                  <CardDescription>Track your successful referrals</CardDescription>
                </CardHeader>
                <CardContent>
                  {isLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : !invitesData || invitesData.invites.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <p>No invite codes generated yet.</p>
                      <p className="text-sm mt-1">Generate your first invite code to get started.</p>
                    </div>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Invite Code</TableHead>
                          <TableHead>Invite Link</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead>Used By</TableHead>
                          <TableHead>Created</TableHead>
                          <TableHead>Expires</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {invitesData.invites.map((invite) => {
                          // Use inviteLink from API if available, otherwise construct from code
                          const inviteLink = invite.inviteLink ||
                            (invite.code && invite.code.trim().length > 0
                              ? `https://pay.railor.xyz/${invite.code}`
                              : null);

                          return (
                            <TableRow key={invite.id}>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  {invite.code && invite.code.trim().length > 0 ? (
                                    <>
                                      <span className="font-mono font-bold text-primary">
                                        {invite.code}
                                      </span>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-6 w-6 text-muted-foreground hover:text-foreground"
                                        onClick={() => handleCopy(invite.code!, "code")}
                                        title="Copy invite code"
                                      >
                                        {copiedCode === invite.code ? (
                                          <CheckCircle2 className="w-3 h-3 text-green-500" />
                                        ) : (
                                          <Copy className="w-3 h-3" />
                                        )}
                                      </Button>
                                    </>
                                  ) : (
                                    <span className="text-muted-foreground font-mono tracking-widest text-xs">••••••••</span>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell>
                                {inviteLink ? (
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-sm text-primary hover:underline">
                                      {inviteLink}
                                    </span>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-6 w-6 text-muted-foreground hover:text-foreground"
                                      onClick={() => handleCopy(inviteLink, "link")}
                                      title="Copy invite link"
                                    >
                                      {copiedCode === inviteLink ? (
                                        <CheckCircle2 className="w-3 h-3 text-green-500" />
                                      ) : (
                                        <Copy className="w-3 h-3" />
                                      )}
                                    </Button>
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground text-sm">—</span>
                                )}
                              </TableCell>
                              <TableCell>{getStatusBadge(invite.status)}</TableCell>
                              <TableCell>
                                <span className="capitalize text-muted-foreground text-sm">
                                  {invite.type.toLowerCase().replace('_', ' ')}
                                </span>
                              </TableCell>
                              <TableCell className="font-mono text-xs">
                                {invite.walletAddressUsed ? (
                                  <span title={invite.walletAddressUsed}>
                                    {invite.walletAddressUsed.slice(0, 6)}...{invite.walletAddressUsed.slice(-4)}
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </TableCell>
                              <TableCell className="text-muted-foreground text-sm">{formatDate(invite.createdAt)}</TableCell>
                              <TableCell className="text-muted-foreground text-sm">{formatDate(invite.expiresAt)}</TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
