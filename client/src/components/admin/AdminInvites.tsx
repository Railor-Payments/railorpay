import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { MoreHorizontal, Plus, Ticket } from "lucide-react";
import { Page } from "@/components/desk/Page";
import { Blank, CopyButton, CopyLine, Figures, Pane, RowsWait, Status } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { day } from "./AdminLists";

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

const expiries = [["1", "1 hour"], ["24", "24 hours"], ["48", "48 hours"], ["168", "7 days"], ["720", "30 days"]] as const;
const kinds = [
  { id: "ADMIN_GENERATED", name: "One use", note: "For one new merchant" },
  { id: "MASTER", name: "Reusable", note: "Many people, one code" },
  { id: "ADMIN_BOOTSTRAP", name: "Bootstrap", note: "Special setup code" },
] as const;
const kindName = (type: string) => kinds.find(kind => kind.id === type)?.name ?? "From a merchant";

export function AdminInvites() {
  const { toast } = useToast();
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
  const [inviteType, setInviteType] = useState<"ADMIN_BOOTSTRAP" | "ADMIN_GENERATED" | "MASTER">("ADMIN_GENERATED");
  const [generationMode, setGenerationMode] = useState<"auto" | "custom">("auto");
  const [expiresInHours, setExpiresInHours] = useState<string>("24");
  const [count, setCount] = useState<string>("1");
  const [customCode, setCustomCode] = useState<string>("");
  const [maxUsages, setMaxUsages] = useState<string>(""); // Empty = unlimited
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

  const close = () => { setGeneratedInvites([]); setGenerateDialogOpen(false); };
  return <Page title="Invite codes" actions={<Button onClick={() => setGenerateDialogOpen(true)}><Plus/>New code</Button>}>
    <Figures items={[
      { label: "Ready to use", value: stats?.unused ?? 0 },
      { label: "Used", value: stats?.used ?? 0 },
      { label: "Expired", value: stats?.expired ?? 0 },
      { label: "All codes", value: stats?.total ?? 0 },
    ]}/>
    <Pane flush>{invitesLoading ? <RowsWait/>
      : !invites.length ? <Blank icon={Ticket} title="No codes yet" action={{ label: "New code", onClick: () => setGenerateDialogOpen(true) }}/>
      : <div className="sheet"><Table>
        <TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Status</TableHead><TableHead>Kind</TableHead><TableHead>Used by</TableHead><TableHead>Created</TableHead><TableHead>Expires</TableHead><TableHead className="text-right"><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader>
        <TableBody>{invites.map(invite => <TableRow key={invite.id}>
          <TableCell>{invite.code ? <span className="inline-flex items-center gap-1"><code className="!text-[var(--text)]">{invite.code}</code><CopyButton text={invite.code} label={`Copy ${invite.code}`} size="icon" variant="ghost" className="h-8 w-8"/></span> : <span className="text-[var(--text-3)]">Hidden</span>}</TableCell>
          <TableCell data-end="true"><Status value={invite.status} label={invite.status === "used" ? "Used" : invite.status === "expired" ? "Expired" : "Ready"} tone={invite.status === "used" ? "ok" : invite.status === "expired" ? "idle" : "open"}/></TableCell>
          <TableCell className="text-[var(--text-2)]">{kindName(invite.type)}</TableCell>
          <TableCell data-full="true" data-label={invite.walletAddressUsed ? "Used by" : ""}>{invite.walletAddressUsed && <code title={invite.walletAddressUsed}>{invite.walletAddressUsed.slice(0, 6)}…{invite.walletAddressUsed.slice(-4)}</code>}</TableCell>
          <TableCell data-hide="true" className="text-[var(--text-2)]">{day(invite.createdAt)}</TableCell>
          <TableCell data-label="Expires" className="text-[var(--text-2)]">{invite.expiresAt ? day(invite.expiresAt) : "Never"}</TableCell>
          <TableCell data-end="true" className="text-right"><DropdownMenu>
            <DropdownMenuTrigger asChild><button type="button" className="desk-icon ml-auto" aria-label="More actions"><MoreHorizontal/></button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {invite.status === "unused" && <DropdownMenuItem disabled={expireMutation.isPending} onSelect={() => expireMutation.mutate(invite.id)}>Expire now</DropdownMenuItem>}
              <DropdownMenuItem disabled={deleteMutation.isPending} className="text-[var(--bad)]" onSelect={() => { if (confirm(`Are you sure you want to delete invite "${invite.code || invite.id}"? This cannot be undone.`)) deleteMutation.mutate(invite.id); }}>Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu></TableCell>
        </TableRow>)}</TableBody>
      </Table></div>}</Pane>

    <Dialog open={generateDialogOpen} onOpenChange={open => open ? setGenerateDialogOpen(true) : close()}><DialogContent>
      <DialogHeader><DialogTitle>{generatedInvites.length ? "Ready to share" : "New invite code"}</DialogTitle><DialogDescription>{generatedInvites.length ? "Send the link. It opens sign-up with the code filled in." : "Pick who can use it and for how long."}</DialogDescription></DialogHeader>
      {generatedInvites.length > 0 ? <div className="form">
        <div className="grid max-h-[320px] gap-2 overflow-y-auto">{generatedInvites.map((invite, i) => <CopyLine key={i} text={invite.inviteLink || `https://pay.railor.xyz/${invite.code}`} label="Copy link"/>)}</div>
        <div className="dlg-foot"><Button type="button" onClick={close}>Done</Button></div>
      </div> : <form className="form" onSubmit={event => { event.preventDefault(); generateMutation.mutate(); }}>
        <div className="tiles" style={{ "--tile": "150px" } as React.CSSProperties} role="group" aria-label="Kind of code">{kinds.map(kind => <button type="button" key={kind.id} aria-pressed={inviteType === kind.id} onClick={() => setInviteType(kind.id)}><span><b>{kind.name}</b><small>{kind.note}</small></span></button>)}</div>
        <fieldset><legend>The code</legend><div className="chips" role="group" aria-label="How the code is made"><button type="button" aria-pressed={generationMode === "auto"} onClick={() => setGenerationMode("auto")}>Make it for me</button><button type="button" aria-pressed={generationMode === "custom"} onClick={() => setGenerationMode("custom")}>Choose my own</button></div></fieldset>
        {generationMode === "custom"
          ? <label className="grid gap-2 text-[.9375rem] font-medium">Your code<Input id="customCode" className="font-mono uppercase" maxLength={20} value={customCode} onChange={event => setCustomCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><span className="hint font-normal">4 to 20 letters and numbers.</span></label>
          : <label className="grid gap-2 text-[.9375rem] font-medium">How many<Input id="count" type="number" min="1" max="50" value={count} onChange={event => setCount(event.target.value)}/></label>}
        <fieldset><legend>Works for</legend><div className="chips" role="group" aria-label="Expiry">{expiries.map(([hours, name]) => <button type="button" key={hours} aria-pressed={expiresInHours === hours} onClick={() => setExpiresInHours(hours)}>{name}</button>)}</div></fieldset>
        {inviteType === "MASTER" && <label className="grid gap-2 text-[.9375rem] font-medium">Most uses (optional)<Input id="maxUsages" type="number" min="1" placeholder="No limit" value={maxUsages} onChange={event => setMaxUsages(event.target.value)}/></label>}
        <div className="dlg-foot"><Button type="button" variant="outline" onClick={close}>Cancel</Button><Button type="submit" disabled={generateMutation.isPending}>{generateMutation.isPending ? "Creating…" : generationMode === "custom" || count === "1" ? "Create code" : "Create codes"}</Button></div>
      </form>}
    </DialogContent></Dialog>
  </Page>;
}
