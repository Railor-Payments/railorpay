import { useState, type FormEvent } from "react";
import { Link } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal, Package, Plus } from "lucide-react";
import type { Destination } from "@shared/settlement";
import { SettlementPicker } from "@/components/SettlementPicker";
import { AmountInput } from "@/components/desk/fields";
import { Page } from "@/components/desk/Page";
import { ProjectPick } from "@/components/desk/ProjectPick";
import { Amount, Blank, CopyLine, Failed, Pane, RowsWait, Status, useNew } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useProjects } from "@/hooks/useProjects";
import { useTestMode } from "@/hooks/useTestMode";
import { apiRequest } from "@/lib/queryClient";
import { problemOf } from "@/lib/problem";

type Product = { id: string; name: string; description: string | null; price: string; destination: Destination; solanaWallet: string | null; active: boolean; projectId: string | null; createdAt: string };
type Draft = { id?: string; name: string; description: string; price: string; destination?: Destination; solanaWallet: string; projectId: string | null };
const empty: Draft = { name: "", description: "", price: "", solanaWallet: "", projectId: null };
const networks: Record<Destination, string> = { USDC: "Arc", EURC: "Arc", USDC_BASE: "Base", USDC_SOLANA: "Solana" };

export default function DashboardProducts() {
  const { testMode } = useTestMode();
  const { projects, nameOf } = useProjects();
  const cache = useQueryClient();
  const mode = testMode ? "test" : "live";
  const [project, setProject] = useState("all");
  const [draft, setDraft] = useState<Draft>();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [link, setLink] = useState<{ name: string; url: string }>();
  const key = ["/api/products", mode];
  const { data, isLoading, isError, refetch } = useQuery<{ items: Product[] }>({ queryKey: key, queryFn: async () => (await apiRequest("GET", `/api/products?mode=${mode}&limit=100`)).json() });
  const items = data?.items ?? [];
  const shown = items.filter(item => project === "all" || (item.projectId ?? "") === project);
  const start = () => { setError(""); setDraft({ ...empty, projectId: project === "all" ? null : project || null }); };
  useNew(start);

  async function run(name: string, work: () => Promise<unknown>) {
    setBusy(name); setError("");
    try { await work(); await cache.invalidateQueries({ queryKey: ["/api/products"] }); return true; }
    catch (cause) { setError(problemOf(cause)); return false; }
    finally { setBusy(""); }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const { id, name, description, price, destination, solanaWallet, projectId } = draft;
    if (!destination) return setError("Choose where the money should arrive.");
    const body = { name, description: description.trim(), price, destination, solanaWallet: destination === "USDC_SOLANA" ? solanaWallet.trim() : null, projectId };
    if (await run("save", () => apiRequest(id ? "PATCH" : "POST", `/api/products${id ? "/" + id : ""}?mode=${mode}`, body))) setDraft(undefined);
  }
  const sell = (item: Product) => run(item.id, async () => {
    const { checkout_url } = await (await apiRequest("POST", `/api/products/${item.id}/checkout?mode=${mode}`, {})).json();
    setLink({ name: item.name, url: checkout_url });
  });
  const turn = (item: Product, active: boolean) => run(item.id, () => apiRequest("PATCH", `/api/products/${item.id}?mode=${mode}`, { active }));

  return <Page title="Products" actions={<Button onClick={start}><Plus/>Add product</Button>}>
    {projects.length > 0 && items.length > 0 && <div className="chips" role="group" aria-label="Filter by project">
      {[["all", "All"], ...projects.map(item => [item.id, item.name]), ["", "No project"]].map(([value, label]) => <button type="button" key={value} aria-pressed={project === value} onClick={() => setProject(value)}>{label}</button>)}
    </div>}
    {error && !draft && <p className="wrong" role="alert">{error}</p>}
    <Pane flush>
      {isLoading ? <RowsWait/>
        : isError ? <Failed retry={() => void refetch()}>Products could not load.</Failed>
        : !items.length ? <Blank icon={Package} title={testMode ? "Add your first test product" : "Add your first product"} action={{ label: "Add product", onClick: start }} second={{ label: "Create one with the API", href: "/developers/api-keys" }}>Set a name and a price once. Then sell it with a link, or from your app with an API key.</Blank>
        : !shown.length ? <Blank title="No products here">Choose another project, or add a product.</Blank>
        : <div className="sheet"><Table>
          <TableHeader><TableRow><TableHead>Product</TableHead><TableHead className="text-right">Price</TableHead><TableHead>Arrives on</TableHead><TableHead>Status</TableHead><TableHead><span className="sr-only">Product actions</span></TableHead></TableRow></TableHeader>
          <TableBody>{shown.map(item => <TableRow key={item.id}>
            <TableCell><b className="block truncate font-medium sm:max-w-[34ch]">{item.name}</b>{item.projectId && <span className="block truncate text-sm text-[var(--text-3)] sm:max-w-[34ch]">{nameOf(item.projectId) ?? "Archived project"}</span>}</TableCell>
            <TableCell data-end="true" className="text-right"><Amount value={item.price} currency={item.destination.split("_")[0]} digits={6}/></TableCell>
            <TableCell className="text-[var(--text-2)]">{networks[item.destination]}</TableCell>
            <TableCell data-end="true"><Status value={item.active ? "active" : "archived"} label={item.active ? "On sale" : "Archived"}/></TableCell>
            <TableCell data-full="true"><div className="sheet-acts">
              {item.active ? <Button variant="outline" size="sm" disabled={!!busy} onClick={() => void sell(item)}>{busy === item.id ? "Working…" : "Get a checkout link"}</Button>
                : <Button variant="outline" size="sm" disabled={!!busy} onClick={() => void turn(item, true)}>Sell again</Button>}
              <DropdownMenu>
                <DropdownMenuTrigger asChild><button type="button" className="desk-icon" aria-label={`More for ${item.name}`}><MoreHorizontal/></button></DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => { setError(""); setDraft({ ...item, description: item.description ?? "", solanaWallet: item.solanaWallet ?? "" }); }}>Edit</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void navigator.clipboard.writeText(item.id)}>Copy product ID</DropdownMenuItem>
                  {item.active && <DropdownMenuItem onSelect={() => void turn(item, false)}>Stop selling</DropdownMenuItem>}
                </DropdownMenuContent>
              </DropdownMenu>
            </div></TableCell>
          </TableRow>)}</TableBody>
        </Table></div>}
    </Pane>

    <Dialog open={!!draft} onOpenChange={open => { if (!open) setDraft(undefined); }}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>{draft?.id ? "Edit product" : "Add a product"}</DialogTitle><DialogDescription>{draft?.id ? "New checkouts use the new details. Open links keep the old price." : testMode ? "A test product. It only accepts test funds." : "Customers pay this price on a hosted checkout."}</DialogDescription></DialogHeader>
        {draft && <form className="form" onSubmit={save}>
          <label className="grid gap-2 text-[.9375rem] font-medium">Name
            <Input autoFocus required maxLength={150} placeholder="Pro plan, 1 month" value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })}/></label>
          <label className="grid gap-2 text-[.9375rem] font-medium">Price
            <AmountInput required step="0.000001" min="0.000001" value={draft.price} onChange={event => setDraft({ ...draft, price: event.target.value })} currency={draft.destination?.split("_")[0]}/></label>
          <SettlementPicker test={testMode} value={draft.destination} choose={destination => setDraft({ ...draft, destination })} wallet={draft.solanaWallet} setWallet={solanaWallet => setDraft({ ...draft, solanaWallet })}/>
          <ProjectPick value={draft.projectId} onChange={projectId => setDraft({ ...draft, projectId })} none="No project"/>
          <label className="grid gap-2 text-[.9375rem] font-medium">Note for you (optional)
            <Input maxLength={500} value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })}/></label>
          {error && <p className="wrong" role="alert">{error}</p>}
          <div className="dlg-foot">
            <Button type="button" variant="outline" onClick={() => setDraft(undefined)}>Cancel</Button>
            <Button type="submit" disabled={busy === "save"}>{busy === "save" ? "Saving…" : draft.id ? "Save product" : "Add product"}</Button>
          </div>
        </form>}
      </DialogContent>
    </Dialog>

    <Dialog open={!!link} onOpenChange={open => { if (!open) setLink(undefined); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Checkout for {link?.name}</DialogTitle><DialogDescription>For one customer, open for 30 minutes. Your app can make a new one for each sale with an <Link href="/developers/api-keys" className="text-link">API key</Link>.</DialogDescription></DialogHeader>
        {link && <CopyLine text={link.url} label="Copy checkout link" href={link.url}/>}
      </DialogContent>
    </Dialog>
  </Page>;
}
