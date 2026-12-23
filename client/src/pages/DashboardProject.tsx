import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Key } from "lucide-react";
import { BrandColors, BrandPreview } from "@/components/BrandPreview";
import { ImagePick } from "@/components/desk/fields";
import { Page } from "@/components/desk/Page";
import { CodeBox, CopyLine, Facts, Failed, Pane, RowsWait, Status } from "@/components/desk/parts";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { projectsEndpoint, type Project } from "@/hooks/useProjects";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { problemOf } from "@/lib/problem";

const back = { href: "/dashboard/projects", label: "All projects" };

/** Loads and keeps one project, so every panel below works on the same copy. */
export default function DashboardProject() {
  const { id = "" } = useParams<{ id: string }>();
  const cache = useQueryClient();
  const key = [projectsEndpoint, id];
  const { data: project, isLoading, isError, refetch } = useQuery<Project>({ queryKey: key, retry: false });
  const keep = (next: Project) => { cache.setQueryData(key, next); void cache.invalidateQueries({ queryKey: [projectsEndpoint], exact: true }); };

  if (!project) return <Page title="Project" back={back}><Pane flush>{isLoading ? <RowsWait rows={4}/> : isError && <Failed retry={() => void refetch()}>This project could not load.</Failed>}</Pane></Page>;
  return <Page title={project.name} back={back} actions={<Button asChild variant="outline"><Link href={`/developers/api-keys?project=${project.id}#new`}><Key/>Create API key</Link></Button>}>
    <Domain project={project} keep={keep}/>
    <Look key={project.id} project={project} keep={keep}/>
    <Pane title="Use it from your code" note="A key made for this project needs no ID. With a key for the whole business, pass the project ID.">
      <div className="form">
        <CodeBox title="JavaScript" code={`const plan = await pay.products.create({\n  name: "Pro plan",\n  price: "29.00",\n  projectId: "${project.id}",\n});\nconst { checkout_url } = await pay.products.checkout(plan.id);`}/>
        <Facts items={[{ label: "Project ID", wide: true, value: <CopyLine text={project.id} label="Copy project ID"/> }]}/>
      </div>
    </Pane>
    <Archive project={project}/>
  </Page>;
}

function Domain({ project, keep }: { project: Project; keep: (project: Project) => void }) {
  const [editing, setEditing] = useState(false);
  const [domain, setDomain] = useState(project.domain ?? "");
  const [way, setWay] = useState<"dns" | "file">("dns");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const form = editing || !project.domain;

  async function run(work: () => Promise<Response>, fallback: string) {
    setBusy(true); setError("");
    try { keep(await (await work()).json()); setEditing(false); }
    catch (cause) { setError(problemOf(cause, fallback)); }
    finally { setBusy(false); }
  }
  const save = (event: FormEvent) => { event.preventDefault(); void run(() => apiRequest("PATCH", `${projectsEndpoint}/${project.id}`, { domain: domain.trim() || null }), "Could not save the domain."); };
  const check = () => void run(() => apiRequest("POST", `${projectsEndpoint}/${project.id}/verify-domain`, {}), "The check did not finish. Try again.");

  return <Pane title="Domain" note={project.domainVerified ? undefined : "Prove you own the website, and live checkouts show this project's name instead of your business name."}
    action={project.domain && !form ? <Status value={project.domainVerified ? "verified" : "pending"} label={project.domainVerified ? "Verified" : "Not verified"} live={false}/> : undefined}>
    {form ? <form className="form" onSubmit={save}>
      <label className="grid gap-2 text-[.9375rem] font-medium">Website
        <Input className="max-w-md" inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="acme.com" value={domain} onChange={event => setDomain(event.target.value)}/></label>
      {project.domainVerified && <p className="hint">A new domain has to be verified again.</p>}
      {error && <p className="wrong" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy || (!domain.trim() && !project.domain)}>{busy ? "Saving…" : "Save domain"}</Button>
        {project.domain && <Button type="button" variant="ghost" disabled={busy} onClick={() => { setEditing(false); setDomain(project.domain ?? ""); setError(""); }}>Cancel</Button>}</div>
    </form> : <div className="form">
      <p className="project-domain">{project.domain}</p>
      {project.verification && <>
        <div className="chips" role="group" aria-label="How to verify">
          <button type="button" aria-pressed={way === "dns"} onClick={() => setWay("dns")}>DNS record</button>
          <button type="button" aria-pressed={way === "file"} onClick={() => setWay("file")}>File on your site</button>
        </div>
        {way === "dns" ? <Facts items={[
          { label: "Add a record of type", value: "TXT" },
          { label: "Name", wide: true, value: <CopyLine text={project.verification.dns.name} label="Copy record name"/> },
          { label: "Value", wide: true, value: <CopyLine text={project.verification.dns.value} label="Copy record value"/> },
        ]}/> : <Facts items={[
          { label: "Publish a text file at", wide: true, value: <CopyLine text={project.verification.file.url} label="Copy file address"/> },
          { label: "With this one line", wide: true, value: <CopyLine text={project.verification.file.content} label="Copy file content"/> },
        ]}/>}
        <p className="hint">{way === "dns" ? "Add it where you bought the domain. Some providers add the domain to the name for you. Then enter only _railorpay." : "Good for hosts such as Vercel or Netlify. In most projects the file goes in public/.well-known/railorpay.txt."}</p>
      </>}
      {error && <p className="wrong" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {!project.domainVerified && <Button type="button" onClick={check} disabled={busy}>{busy ? "Checking…" : "Check now"}</Button>}
        <Button type="button" variant="ghost" onClick={() => { setError(""); setDomain(project.domain ?? ""); setEditing(true); }} disabled={busy}>Change domain</Button>
      </div>
    </div>}
  </Pane>;
}

function Look({ project, keep }: { project: Project; keep: (project: Project) => void }) {
  const saved = { name: project.name, color: project.color, logoUrl: project.logoUrl ?? "", supportEmail: project.supportEmail ?? "" };
  const [draft, setDraft] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean }>();
  const update = (changes: Partial<typeof draft>) => { setNote(undefined); setDraft(now => ({ ...now, ...changes })); };
  const changed = (Object.keys(saved) as (keyof typeof saved)[]).some(field => saved[field] !== draft[field]);
  useEffect(() => {
    if (!changed) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [changed]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setNote(undefined);
    try {
      const next: Project = await (await apiRequest("PATCH", `${projectsEndpoint}/${project.id}`, { name: draft.name, color: draft.color, logoUrl: draft.logoUrl.trim() || null, supportEmail: draft.supportEmail.trim() || null })).json();
      keep(next);
      setDraft({ name: next.name, color: next.color, logoUrl: next.logoUrl ?? "", supportEmail: next.supportEmail ?? "" });
      setNote({ text: "Saved." });
    } catch (cause) { setNote({ text: problemOf(cause, "Could not save. Try again."), bad: true }); }
    finally { setBusy(false); }
  }

  return <Pane title="Checkout look" note="What your customers see when they pay for this project.">
    <div className="brand-edit">
      <form className="form content-start" onSubmit={save}>
        <label className="grid gap-2 text-[.9375rem] font-medium">Name
          <Input required minLength={2} maxLength={80} value={draft.name} onChange={event => update({ name: event.target.value })}/></label>
        <ImagePick label="Logo" value={{ url: draft.logoUrl }} onChange={picture => update({ logoUrl: picture.uploadedUrl || picture.url || "" })}/>
        <BrandColors value={draft.color} onChange={color => update({ color })}/>
        <label className="grid gap-2 text-[.9375rem] font-medium">Support email (optional)
          <Input type="email" spellCheck={false} placeholder="help@acme.com" value={draft.supportEmail} onChange={event => update({ supportEmail: event.target.value })}/></label>
        <div className="flex flex-wrap items-center gap-3"><Button type="submit" disabled={busy || !changed}>{busy ? "Saving…" : "Save look"}</Button>
          <p role="status" className={note?.bad ? "wrong" : "hint"}>{note?.text}</p></div>
      </form>
      <BrandPreview look color={draft.color} logo={draft.logoUrl} name={draft.name} email={draft.supportEmail}>{project.domainVerified ? undefined : "Test checkouts look like this now. Live ones do once your domain is verified."}</BrandPreview>
    </div>
  </Pane>;
}

function Archive({ project }: { project: Project }) {
  const cache = useQueryClient();
  const [, go] = useLocation();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  async function archive() {
    setBusy(true);
    try {
      await apiRequest("DELETE", `${projectsEndpoint}/${project.id}`);
      await cache.invalidateQueries({ queryKey: [projectsEndpoint], exact: true });
      toast({ title: `${project.name} archived` });
      go("/dashboard/projects");
    } catch (cause) { toast({ title: "Not archived", description: problemOf(cause), variant: "destructive" }); setOpen(false); }
    finally { setBusy(false); }
  }
  return <Pane title="Archive this project" note="Its API keys, products and webhooks stop working. Past payments stay in your records." action={<Button variant="outline" onClick={() => setOpen(true)}>Archive</Button>}>
    <AlertDialog open={open} onOpenChange={setOpen}><AlertDialogContent>
      <AlertDialogHeader><AlertDialogTitle>Archive {project.name}?</AlertDialogTitle><AlertDialogDescription>API keys made for this project stop at once and cannot be brought back. Checkout links that are already open can still be paid.</AlertDialogDescription></AlertDialogHeader>
      <AlertDialogFooter><AlertDialogCancel disabled={busy}>Keep it</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={event => { event.preventDefault(); void archive(); }}>{busy ? "Archiving…" : "Archive project"}</AlertDialogAction></AlertDialogFooter>
    </AlertDialogContent></AlertDialog>
  </Pane>;
}
