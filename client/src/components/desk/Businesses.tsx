import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Check, ChevronsUpDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/queryClient";
import { problemOf } from "@/lib/problem";

type Business = { id: string; name: string; logoUrl: string | null; verified: boolean; current: boolean };

/** Accounts opened with a wallet start with an address for a name. */
const shown = (name: string) => /^0x/i.test(name) || name === "Merchant" ? "My business" : name;

function Mark({ business }: { business: Business }) {
  return business.logoUrl ? <img src={business.logoUrl} alt=""/> : <i>{shown(business.name).charAt(0).toUpperCase()}</i>;
}

/** The open business, the others behind it, and a way to add one. */
export function Businesses() {
  const cache = useQueryClient();
  const { data } = useQuery<{ items: Business[] }>({ queryKey: ["/api/businesses"], retry: false });
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const items = data?.items ?? [];
  const current = items.find(item => item.current);

  // Everything on screen belongs to one business, so changing it starts the workspace afresh.
  const enter = () => { cache.clear(); location.assign("/dashboard"); };
  async function open(id: string) {
    if (busy || id === current?.id) return;
    setBusy(true); setError("");
    try { await apiRequest("POST", `/api/businesses/${id}/open`, {}); enter(); }
    catch (cause) { setError(problemOf(cause, "Could not switch. Try again.")); setBusy(false); }
  }
  async function add(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try { await apiRequest("POST", "/api/businesses", { name }); enter(); }
    catch (cause) { setError(problemOf(cause, "Could not add the business. Try again.")); setBusy(false); }
  }

  if (!current) return null;
  return <div className="desk-business">
    <DropdownMenu>
      <DropdownMenuTrigger className="desk-account" aria-label={`Business: ${shown(current.name)}. Switch or add`} disabled={busy} data-testid="button-business">
        <Mark business={current}/>
        <span><b>{shown(current.name)}</b><small>{current.verified ? "Verified business" : "Business"}</small></span>
        <ChevronsUpDown/>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Your businesses</DropdownMenuLabel>
        {items.map(item => <DropdownMenuItem key={item.id} onSelect={() => void open(item.id)} className="desk-business-item">
          <span>{shown(item.name)}</span>{item.verified && <BadgeCheck aria-label="Verified"/>}{item.current && <Check aria-label="Open now"/>}
        </DropdownMenuItem>)}
        <DropdownMenuSeparator/>
        <DropdownMenuItem onSelect={() => { setError(""); setName(""); setAdding(true); }}><Plus/>Add a business</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    {error && !adding && <small className="desk-account-error" role="alert">{error}</small>}
    <Dialog open={adding} onOpenChange={setAdding}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a business</DialogTitle>
          <DialogDescription>For a separate company. It gets its own verification, wallet, payments and keys. For another product of the same company, add a project instead.</DialogDescription>
        </DialogHeader>
        <form className="form" onSubmit={add}>
          <label className="grid gap-2 text-[.9375rem] font-medium">Business name
            <Input autoFocus value={name} minLength={2} maxLength={80} required placeholder="Acme GmbH" onChange={event => setName(event.target.value)}/></label>
          {error && <p className="wrong" role="alert">{error}</p>}
          <div className="dlg-foot">
            <Button type="button" variant="outline" onClick={() => setAdding(false)} disabled={busy}>Cancel</Button>
            <Button type="submit" disabled={busy || name.trim().length < 2}>{busy ? "Adding…" : "Add and open"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </div>;
}
