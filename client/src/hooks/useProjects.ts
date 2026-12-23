import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";

export type Project = {
  id: string;
  name: string;
  domain: string | null;
  domainVerified: boolean;
  logoUrl: string | null;
  color: string;
  supportEmail: string | null;
  createdAt: string;
  verification: { dns: { type: string; name: string; value: string }; file: { url: string; content: string } } | null;
};

export const projectsEndpoint = "/api/projects";

/** Projects of the open business. */
export function useProjects() {
  const { merchant } = useAuth();
  const query = useQuery<{ items: Project[] }>({ queryKey: [projectsEndpoint], enabled: !!merchant, staleTime: 10_000 });
  const projects = query.data?.items ?? [];
  return { ...query, projects, nameOf: (id?: string | null) => projects.find(project => project.id === id)?.name };
}
