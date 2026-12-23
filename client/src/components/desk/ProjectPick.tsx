import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useProjects, type Project } from "@/hooks/useProjects";

const NONE = "business";

/** Which project something belongs to. Renders nothing until the business has a project. */
export function ProjectPick({ value, onChange, label = "Project", none = "Whole business", hint }: {
  value: string | null; onChange: (id: string | null) => void; label?: string; none?: string; hint?: string;
}) {
  const { projects } = useProjects();
  if (!projects.length) return null;
  return <div className="grid gap-2">
    <span className="text-[.9375rem] font-medium" id="project-pick">{label}</span>
    <Select value={value ?? NONE} onValueChange={next => onChange(next === NONE ? null : next)}>
      <SelectTrigger aria-labelledby="project-pick"><SelectValue/></SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>{none}</SelectItem>
        {projects.map(project => <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>)}
      </SelectContent>
    </Select>
    {hint && <p className="hint">{hint}</p>}
  </div>;
}

/** A project's logo, or its first letter on its colour. */
export function ProjectMark({ project }: { project: Pick<Project, "name" | "logoUrl" | "color"> }) {
  return <i className="project-mark" aria-hidden="true" style={{ backgroundColor: project.color }}>
    {project.logoUrl ? <img src={project.logoUrl} alt="" onError={event => { event.currentTarget.hidden = true; }}/> : project.name.charAt(0).toUpperCase()}
  </i>;
}
