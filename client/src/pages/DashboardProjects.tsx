import { useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Boxes, ChevronRight, Plus } from "lucide-react";
import { Page } from "@/components/desk/Page";
import { ProjectMark } from "@/components/desk/ProjectPick";
import { Blank, Failed, Pane, RowsWait, Status, useNew } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { projectsEndpoint, useProjects, type Project } from "@/hooks/useProjects";
import { apiRequest } from "@/lib/queryClient";
import { problemOf } from "@/lib/problem";

export default function DashboardProjects() {
  const { projects, isLoading, isError, refetch } = useProjects();
  const cache = useQueryClient();
  const [, go] = useLocation();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const start = () => { setName(""); setDomain(""); setError(""); setOpen(true); };
  useNew(start);

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const created: Project = await (await apiRequest("POST", projectsEndpoint, { name, domain: domain.trim() || null })).json();
      await cache.invalidateQueries({ queryKey: [projectsEndpoint] });
      go("/dashboard/projects/" + created.id);
    } catch (cause) { setError(problemOf(cause, "Could not add the project. Try again.")); }
    finally { setBusy(false); }
  }

  return <Page title="Projects" actions={<Button onClick={start}><Plus/>Add project</Button>}>
    <Pane flush>
      {isLoading ? <RowsWait rows={3}/>
        : isError ? <Failed retry={() => void refetch()}>Projects could not load.</Failed>
        : !projects.length ? <Blank icon={Boxes} title="Run several products from one business" action={{ label: "Add your first project", onClick: start }}>Each project has its own name, domain, checkout look, products and API keys. Verification and your wallet stay shared.</Blank>
        : <div className="rows">{projects.map(project => <Link key={project.id} href={"/dashboard/projects/" + project.id} className="row project-row">
          <div><ProjectMark project={project}/><span><b>{project.name}</b><p>{project.domain ?? "No domain yet"}</p></span></div>
          {project.domain && <Status value={project.domainVerified ? "verified" : "pending"} label={project.domainVerified ? "Domain verified" : "Verify domain"} live={false}/>}
          <ChevronRight className="w-[18px] text-[var(--text-3)]" aria-hidden="true"/>
        </Link>)}</div>}
    </Pane>

    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Add a project</DialogTitle><DialogDescription>One product, app or website. Customers see its name at checkout.</DialogDescription></DialogHeader>
        <form className="form" onSubmit={create}>
          <label className="grid gap-2 text-[.9375rem] font-medium">Name
            <Input autoFocus required minLength={2} maxLength={80} placeholder="Acme CRM" value={name} onChange={event => setName(event.target.value)}/></label>
          <label className="grid gap-2 text-[.9375rem] font-medium">Website (optional)
            <Input inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="acme.com" value={domain} onChange={event => setDomain(event.target.value)}/></label>
          {error && <p className="wrong" role="alert">{error}</p>}
          <div className="dlg-foot">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button type="submit" disabled={busy || name.trim().length < 2}>{busy ? "Adding…" : "Add project"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </Page>;
}
