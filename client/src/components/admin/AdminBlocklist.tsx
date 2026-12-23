import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Ban, Plus } from "lucide-react";
import { Page } from "@/components/desk/Page";
import { Blank, Failed, Pane, RowsWait } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { day } from "./AdminLists";

interface BlocklistEntry {
  id: string;
  type: "wallet" | "merchant" | "email";
  value: string;
  reason: string | null;
  createdAt: string;
  blockedBy: string | null;
}

const kinds = [["wallet", "Wallet"], ["merchant", "Merchant ID"], ["email", "Email"]] as const;

export function AdminBlocklist() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [newType, setNewType] = useState<"wallet" | "merchant" | "email">("wallet");
  const [newValue, setNewValue] = useState("");
  const [newReason, setNewReason] = useState("");

  const { data: bEntries = [], isLoading, isError, refetch } = useQuery<BlocklistEntry[]>({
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

  return <Page title="Blocklist" actions={<Button onClick={() => setOpen(true)}><Plus/>Block someone</Button>}>
    <Pane flush>{isLoading ? <RowsWait/> : isError ? <Failed retry={() => void refetch()}>The blocklist could not load.</Failed>
      : !bEntries.length ? <Blank icon={Ban} title="Nobody is blocked" action={{ label: "Block someone", onClick: () => setOpen(true) }}>Blocked wallets, merchants and emails cannot use Railor Pay.</Blank>
      : <div className="sheet"><Table>
        <TableHeader><TableRow><TableHead>Blocked</TableHead><TableHead>Type</TableHead><TableHead>Reason</TableHead><TableHead>Added</TableHead><TableHead className="text-right"><span className="sr-only">Remove</span></TableHead></TableRow></TableHeader>
        <TableBody>{bEntries.map(entry => <TableRow key={entry.id}>
          <TableCell data-full="true"><code className="!text-[var(--text)] break-all">{entry.value}</code></TableCell>
          <TableCell className="capitalize text-[var(--text-2)]">{entry.type}</TableCell>
          <TableCell data-full="true" className="text-[var(--text-2)]">{entry.reason}</TableCell>
          <TableCell className="text-[var(--text-2)]">{day(entry.createdAt)}</TableCell>
          <TableCell data-end="true" className="text-right"><Button variant="outline" size="sm" onClick={() => deleteMutation.mutate(entry.id)} disabled={deleteMutation.isPending}>Unblock</Button></TableCell>
        </TableRow>)}</TableBody>
      </Table></div>}</Pane>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent>
      <DialogHeader><DialogTitle>Block someone</DialogTitle><DialogDescription>They lose access until you remove them from the list.</DialogDescription></DialogHeader>
      <form className="form" onSubmit={event => { event.preventDefault(); addMutation.mutate(); }}>
        <div className="chips" role="group" aria-label="What to block">{kinds.map(([id, name]) => <button type="button" key={id} aria-pressed={newType === id} onClick={() => setNewType(id)}>{name}</button>)}</div>
        <label className="grid gap-2 text-[.9375rem] font-medium">{kinds.find(([id]) => id === newType)?.[1]}<Input value={newValue} onChange={event => setNewValue(event.target.value)} placeholder={newType === "wallet" ? "0x…" : newType === "email" ? "user@example.com" : ""}/></label>
        <label className="grid gap-2 text-[.9375rem] font-medium">Reason (optional)<Input value={newReason} onChange={event => setNewReason(event.target.value)}/></label>
        <div className="dlg-foot"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="destructive" disabled={addMutation.isPending || !newValue}>{addMutation.isPending ? "Blocking…" : "Block"}</Button></div>
      </form>
    </DialogContent></Dialog>
  </Page>;
}
