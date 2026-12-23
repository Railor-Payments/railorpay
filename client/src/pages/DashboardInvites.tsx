import { useState, type CSSProperties } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Gift, Plus } from "lucide-react";
import { Page } from "@/components/desk/Page";
import { Blank, CopyButton, CopyLine, Failed, Figures, Pane, RowsWait, Status } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { REFERRAL_TIERS, getNextTier, getReferralsToNextTier, getTierFromCount } from "@/lib/referralTiers";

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
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
  const [newInviteCode, setNewInviteCode] = useState<string | null>(null);
  const [newInviteLink, setNewInviteLink] = useState<string | null>(null);

  const { data: invitesData, isLoading, isError, refetch } = useQuery<InvitesResponse>({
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

  const count = referralStats?.referralCount || 0;
  const tier = getTierFromCount(count), next = getNextTier(count), left = getReferralsToNextTier(count);
  const quota = invitesData?.quota;
  const day = (value: string | null) => value ? new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "Never";
  const close = () => { setGenerateDialogOpen(false); setNewInviteCode(null); setNewInviteLink(null); };

  return <Page title="Refer and earn" actions={<Button onClick={() => setGenerateDialogOpen(true)} disabled={!quota || quota.remaining <= 0}><Plus/>Generate code</Button>}>
    <section className="reward pane">
      <div><h2>They get 3 days of Premium. You get a week.</h2><p>Each time someone signs up with your code. Official team codes give the new person a month instead.</p></div>
      <ol className="ladder" aria-label="Referral tiers">{REFERRAL_TIERS.map((step, i) => <li key={step.name} data-on={count >= step.minReferrals} aria-current={tier?.name === step.name ? "step" : undefined} style={{ "--i": i } as CSSProperties}>
        <img src={`/brand/scene/coin-${i + 1}.webp`} alt="" width="160" height="160" loading="lazy"/>
        <b>{step.name}</b><span>{step.minReferrals} signups</span>
      </li>)}</ol>
      <p className="reward-next">{next ? <><b>{count}</b> signup{count === 1 ? "" : "s"} so far. {left} more to reach {next.name}.</> : <>You reached the highest tier with <b>{count}</b> signups.</>}</p>
    </section>

    <Figures items={[
      { label: "Codes per week", value: quota?.weeklyAllowance ?? "—" },
      { label: "Made this week", value: quota?.used ?? "—" },
      { label: "Left this week", value: quota?.remaining ?? "—" },
    ]}/>

    <Pane title="Your codes" flush>
      {isLoading ? <RowsWait/>
        : isError ? <Failed retry={() => void refetch()}>Your codes could not load.</Failed>
        : !invitesData?.invites.length ? <Blank icon={Gift} title="No codes yet" action={quota && quota.remaining > 0 ? { label: "Generate code", onClick: () => setGenerateDialogOpen(true) } : undefined}>Make one and send it to another business.</Blank>
        : <div className="sheet"><Table>
          <TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Status</TableHead><TableHead>Used by</TableHead><TableHead>Created</TableHead><TableHead>Expires</TableHead><TableHead><span className="sr-only">Copy</span></TableHead></TableRow></TableHeader>
          <TableBody>{invitesData.invites.map(invite => {
            // Use the link from the API if there is one, otherwise build it from the code.
            const code = invite.code?.trim(), link = invite.inviteLink || (code ? `https://pay.railor.xyz/${code}` : null);
            return <TableRow key={invite.id}>
              <TableCell>{code ? <span className="mono !text-base !text-foreground">{code}</span> : <span className="text-[var(--text-3)]">Hidden</span>}</TableCell>
              <TableCell data-end="true"><Status value={invite.status} tone={invite.status === "unused" ? "open" : undefined}/></TableCell>
              <TableCell data-hide={!invite.walletAddressUsed}>{invite.walletAddressUsed ? <code title={invite.walletAddressUsed}>{invite.walletAddressUsed.slice(0, 6)}…{invite.walletAddressUsed.slice(-4)}</code> : <span className="text-[var(--text-3)]">Nobody yet</span>}</TableCell>
              <TableCell data-label="Created" className="text-[var(--text-2)]">{day(invite.createdAt)}</TableCell>
              <TableCell data-label="Expires" className="text-[var(--text-2)]">{day(invite.expiresAt)}</TableCell>
              <TableCell data-full="true">{link && <div className="sheet-acts"><CopyButton text={code || ""} label="Copy code"/><CopyButton text={link} label="Copy link"/></div>}</TableCell>
            </TableRow>;
          })}</TableBody>
        </Table></div>}
    </Pane>

    <Dialog open={generateDialogOpen} onOpenChange={open => open ? setGenerateDialogOpen(true) : close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{newInviteCode ? "Your new code" : "Generate a referral code"}</DialogTitle>
          <DialogDescription>{newInviteCode ? "Save it now. It will not be shown again." : `You have ${quota?.remaining || 0} left this week.`}</DialogDescription>
        </DialogHeader>
        {newInviteCode ? <div className="form">
          <CopyLine text={newInviteCode} label="Copy code"/>
          <CopyLine text={newInviteLink || ""} label="Copy link"/>
          <div className="dlg-foot">
            <Button type="button" variant="outline" onClick={() => { if (newInviteLink) window.open(newInviteLink, "_blank"); }}><ExternalLink/>Open link</Button>
            <Button type="button" onClick={close}>Done</Button>
          </div>
        </div> : <div className="dlg-foot">
          <Button type="button" variant="outline" onClick={close}>Cancel</Button>
          <Button type="button" onClick={() => generateMutation.mutate()} disabled={generateMutation.isPending}>{generateMutation.isPending ? "Generating…" : "Generate code"}</Button>
        </div>}
      </DialogContent>
    </Dialog>
  </Page>;
}
