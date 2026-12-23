import { RailorPayClient } from "./client";

export interface ProjectInput {
  name: string;
  /** A website such as "acme.com". Live checkouts show the project once this is verified. */
  domain?: string | null;
  logoUrl?: string | null;
  /** Button colour as "#rrggbb". */
  color?: string;
  supportEmail?: string | null;
}
export interface Project extends Required<ProjectInput> {
  id: string;
  domainVerified: boolean;
  domainVerifiedAt: string | null;
  createdAt: string;
  archivedAt: string | null;
  /** What to publish to prove the domain. Null when there is nothing left to prove. */
  verification: {
    dns: { type: "TXT"; name: string; value: string };
    file: { url: string; content: string };
  } | null;
}
export class Projects {
  constructor(private client: RailorPayClient) {}
  create(data: ProjectInput) {
    return this.client.request<Project>("/api/projects", { method: "POST", body: JSON.stringify(data) });
  }
  list() {
    return this.client.request<{ items: Project[] }>("/api/projects");
  }
  get(id: string) {
    return this.client.request<Project>("/api/projects/" + encodeURIComponent(id));
  }
  update(id: string, data: Partial<ProjectInput>) {
    return this.client.request<Project>("/api/projects/" + encodeURIComponent(id), { method: "PATCH", body: JSON.stringify(data) });
  }
  /** Looks for the code on the domain. Throws until it is found. */
  verifyDomain(id: string) {
    return this.client.request<Project>("/api/projects/" + encodeURIComponent(id) + "/verify-domain", { method: "POST", body: "{}" });
  }
  /** Stops the project's keys, products and webhooks. Past payments stay. */
  archive(id: string) {
    return this.client.request<{ archived: true; keysRevoked: number; webhooksStopped: number }>("/api/projects/" + encodeURIComponent(id), { method: "DELETE" });
  }
}
