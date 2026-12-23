import { eq } from "drizzle-orm";
import { payProjects, type Payment } from "../../shared/schema.js";
import type { CheckoutBrand } from "../../shared/checkoutBrand.js";
import { requireDb } from "../db.js";

export type CheckoutProject = { name: string; logoUrl: string | null; domain: string | null; brand: CheckoutBrand };

/**
 * The project's own look on a checkout. On live payments it appears only once its domain is verified,
 * so nobody can take real money under a name they do not control. Until then the verified business shows.
 */
export async function checkoutProject(payment: Pick<Payment, "projectId" | "isTest">): Promise<CheckoutProject | null> {
  if (!payment.projectId) return null;
  const [project] = await requireDb().select().from(payProjects).where(eq(payProjects.id, payment.projectId));
  if (!project || (!payment.isTest && !project.domainVerifiedAt)) return null;
  return {
    name: project.name,
    logoUrl: project.logoUrl,
    domain: project.domainVerifiedAt ? project.domain : null,
    brand: { enabled: true, color: project.color, email: project.supportEmail ?? "" },
  };
}
