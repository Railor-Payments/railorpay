import { useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, KeyRound, Plus } from "lucide-react";
import { labels, permissions, presets, type Permission } from "@shared/payAccess";
import { Page } from "@/components/desk/Page";
import { ProjectPick } from "@/components/desk/ProjectPick";
import { Blank, CodeBox, CopyButton, CopyLine, Failed, Pane, RowsWait, Status, useNew } from "@/components/desk/parts";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { useProjects } from "@/hooks/useProjects";
import { useTestMode } from "@/hooks/useTestMode";
import { AI_SETUP_PROMPT } from "@/lib/aiSetupPrompt";
import { problemOf } from "@/lib/problem";
import { apiRequest } from "@/lib/queryClient";
import { sdk } from "@shared/sdk";

const endpoint = "/api/developers/api-keys";
type Access = {
  id: string;
  name: string | null;
  projectId: string | null;
  mode: "test" | "live";
  display: string;
  permissions: Permission[];
  lastUsedAt: string | null;
  createdAt: string;
};
const examples = {
  JavaScript:
    'import RailorPay from "railorpay";\nconst pay = new RailorPay(process.env.RAILOR_PAY_SECRET_KEY);\nconst item = await pay.products.create({ name: "Studio pass", price: "100.00" });\nconst { checkout_url } = await pay.products.checkout(item.id);',
  Python:
    'import os, railorpay\npay = railorpay.RailorPay(os.environ["RAILOR_PAY_SECRET_KEY"])\nitem = pay.products.create(name="Studio pass", price="100.00")\nurl = pay.products.checkout(item["id"])["checkout_url"]',
};

const allowed = (mode: Access["mode"]) => permissions.filter(scope => mode === "live" || scope !== "webhooks:manage");
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every(item => b.includes(item));

function used(value: string | null) {
  if (!value) return "Never used";
  const days = Math.floor((Date.now() - Date.parse(value)) / 86_400_000);
  return days < 1 ? "Used today" : days === 1 ? "Used yesterday" : `Used ${days} days ago`;
}

/** Ready-made choices first. The full list waits behind them. */
function Grants({ mode, value, onChange }: { mode: Access["mode"]; value: Permission[]; onChange: (value: Permission[]) => void }) {
  const available = allowed(mode);
  const choices = presets.map(preset => ({ ...preset, permissions: preset.permissions.filter(scope => available.includes(scope)) }));
  return <div className="grid gap-3">
    <fieldset className="grid min-w-0 gap-2">
      <legend>What it may do</legend>
      <div className="grant-sets">{choices.map(choice => <button type="button" key={choice.id} aria-pressed={same(choice.permissions, value)} onClick={() => onChange(choice.permissions)}><b>{choice.title}</b><small>{choice.note}</small></button>)}</div>
    </fieldset>
    <details className="fold" open={!choices.some(choice => same(choice.permissions, value)) || undefined}>
      <summary>Exact permissions ({value.length})</summary>
      <div><div className="grants">{available.map(scope => <label key={scope} className="check">
        <input type="checkbox" checked={value.includes(scope)} onChange={event => onChange(event.target.checked ? [...value, scope] : value.filter(item => item !== scope))}/>
        <span>{labels[scope]}<small><code>{scope}</code></small></span>
      </label>)}</div></div>
    </details>
  </div>;
}

type Draft = { id?: string; mode: Access["mode"]; name: string; projectId: string | null; permissions: Permission[] };

function Keys() {
  const { merchant } = useAuth();
  const { testMode } = useTestMode();
  const { nameOf, isLoading: projectsLoading } = useProjects();
  const query = useQuery<Access[]>({ queryKey: [endpoint], enabled: !!merchant?.id, retry: false, staleTime: 0 });
  const [draft, setDraft] = useState<Draft>();
  const [secret, setSecret] = useState("");
  const [ending, setEnding] = useState<Access>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const keys = query.data ?? [];

  const start = () => {
    setSecret(""); setError("");
    setDraft({ mode: testMode ? "test" : "live", name: "", projectId: new URLSearchParams(location.search).get("project"), permissions: presets[0].permissions });
  };
  useNew(start);
  const close = () => { setDraft(undefined); setSecret(""); };

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setBusy(true); setError("");
    try {
      const body = { name: draft.name, permissions: draft.permissions.filter(scope => allowed(draft.mode).includes(scope)) };
      const result = await (await (draft.id ? apiRequest("PATCH", `${endpoint}/${draft.id}`, body)
        : apiRequest("POST", endpoint + "/create", { ...body, mode: draft.mode, projectId: draft.projectId }))).json();
      if (result.key) setSecret(result.key); else close();
      void query.refetch();
    } catch (cause) { setError(problemOf(cause, "The key was not saved. Try again.")); }
    finally { setBusy(false); }
  }
  async function revoke() {
    if (!ending) return;
    setBusy(true); setError("");
    try { await apiRequest("DELETE", `${endpoint}/${ending.id}`); void query.refetch(); }
    catch (cause) { setError(problemOf(cause, "The key was not revoked. Try again.")); }
    finally { setBusy(false); setEnding(undefined); }
  }

  return <Pane title="Your keys" note="Keep keys on your server. Make one per app, so you can revoke it alone." action={<Button size="sm" onClick={start}><Plus/>Create key</Button>} flush>
    {error && !draft && <Failed>{error}</Failed>}
    {query.isLoading ? <RowsWait rows={2}/>
      : query.isError ? <Failed retry={() => void query.refetch()}>API access could not load.</Failed>
      : !keys.length ? <Blank icon={KeyRound} title="No keys yet" action={{ label: testMode ? "Create a test key" : "Create a live key", onClick: start }}>Your server uses a key to create products, start checkouts and read payments.</Blank>
      : <div className="rows">{keys.map(key => <div key={key.id} className="row key-row">
        <div><b>{key.name || "Unnamed key"}</b> <code>{key.display}</code>
          <p>{key.projectId ? projectsLoading ? "One project" : `Only ${nameOf(key.projectId) ?? "an archived project"}` : "Whole business"} · {used(key.lastUsedAt)}</p></div>
        <Status value={key.mode} label={key.mode === "test" ? "Test" : "Live"} tone={key.mode === "test" ? "wait" : "ok"} live={false}/>
        <Button variant="outline" size="sm" onClick={() => { setError(""); setSecret(""); setDraft({ id: key.id, mode: key.mode, name: key.name ?? "", projectId: key.projectId, permissions: key.permissions }); }}>Edit</Button>
        <Button variant="ghost" size="sm" onClick={() => setEnding(key)}>Revoke</Button>
      </div>)}</div>}

    <Dialog open={!!draft} onOpenChange={open => { if (!open) close(); }}>
      <DialogContent className="sm:max-w-xl" onInteractOutside={event => { if (secret) event.preventDefault(); }}>
        <DialogHeader>
          <DialogTitle>{secret ? "Copy your key now" : draft?.id ? "Edit key" : `Create a ${draft?.mode ?? "test"} key`}</DialogTitle>
          <DialogDescription>{secret ? "It is shown only once. Put it in your server's .env file." : draft?.id ? "Changes apply at once. The key itself stays the same." : draft?.mode === "live" ? "Payments made with it move real money." : "It only moves test funds. Turn off test mode at the top to make a live key."}</DialogDescription>
        </DialogHeader>
        {secret ? <div className="form">
          <CopyLine text={secret} label="Copy key"/>
          <div className="dlg-foot"><CopyButton text={"RAILOR_PAY_SECRET_KEY=" + secret} label="Copy .env line" size="default"/><Button type="button" onClick={close}>I saved it</Button></div>
        </div> : draft && <form className="form" onSubmit={save}>
          <label className="grid gap-2 text-[.9375rem] font-medium">Name (optional)
            <Input autoFocus maxLength={60} placeholder="Website backend" value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })}/></label>
          {!draft.id && <ProjectPick label="Works for" value={draft.projectId} onChange={projectId => setDraft({ ...draft, projectId })} hint={draft.projectId ? "It cannot see or change anything outside this project." : undefined}/>}
          <Grants mode={draft.mode} value={draft.permissions} onChange={next => setDraft({ ...draft, permissions: next })}/>
          {error && <p className="wrong" role="alert">{error}</p>}
          <div className="dlg-foot">
            <Button type="button" variant="outline" onClick={close} disabled={busy}>Cancel</Button>
            <Button type="submit" disabled={busy || !draft.permissions.length}>{busy ? "Saving…" : draft.id ? "Save key" : "Create key"}</Button>
          </div>
        </form>}
      </DialogContent>
    </Dialog>

    <AlertDialog open={!!ending} onOpenChange={open => { if (!open) setEnding(undefined); }}><AlertDialogContent>
      <AlertDialogHeader><AlertDialogTitle>Revoke {ending?.name || ending?.display}?</AlertDialogTitle><AlertDialogDescription>Any app that uses this key loses access at once. A revoked key cannot be brought back.</AlertDialogDescription></AlertDialogHeader>
      <AlertDialogFooter><AlertDialogCancel disabled={busy}>Keep it</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={event => { event.preventDefault(); void revoke(); }}>{busy ? "Revoking…" : "Revoke key"}</AlertDialogAction></AlertDialogFooter>
    </AlertDialogContent></AlertDialog>
  </Pane>;
}

function BuildWithIt() {
  const [language, setLanguage] = useState<keyof typeof examples>("JavaScript");
  const install = useMemo(() => language === "Python" ? sdk.python.install : sdk.node.install, [language]);
  return <>
    <section className="pane prompt-pane">
      <img src="/brand/scene/line.webp" alt="" loading="lazy"/>
      <div>
        <h2>Let your AI editor do it</h2>
        <p>Paste one prompt into Claude Code, Cursor, Codex or ChatGPT. It adds checkout and a verified webhook to your project. Your key is never in the prompt.</p>
        <div className="flex flex-wrap gap-2"><CopyButton text={AI_SETUP_PROMPT} label="Copy setup prompt" variant="default" size="default"/><Button variant="ghost" asChild><a href="/docs#ai-setup">What it does</a></Button></div>
      </div>
    </section>
    <Pane title="Or write it yourself" action={<div className="chips" role="group" aria-label="Language">{(["JavaScript", "Python"] as const).map(name => <button type="button" key={name} aria-pressed={language === name} onClick={() => setLanguage(name)}>{name}</button>)}</div>}>
      <div className="form">
        <CopyLine text={install} label="Copy install command"/>
        <CodeBox title={language} code={examples[language]} label="Copy example"/>
        <p className="hint">Keep the key on your server and send customers only the checkout link. <a className="text-link" href="/docs">SDK docs<ArrowUpRight className="inline w-4"/></a></p>
      </div>
    </Pane>
  </>;
}

export default function DevelopersAPIKeys() {
  return <Page title="API access">
    <Keys/>
    <div className="pane-pair" data-even="true"><BuildWithIt/></div>
  </Page>;
}
