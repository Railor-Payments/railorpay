export const permissions = [
  "products:read",
  "products:write",
  "payments:create",
  "payments:read",
  "payments:manage",
  "projects:read",
  "projects:write",
  "wallets:override",
  "webhooks:manage",
] as const;
export type Permission = (typeof permissions)[number];
export const labels: Record<Permission, string> = {
  "products:read": "View products and prices",
  "products:write": "Create, edit and archive products",
  "payments:create": "Create checkout links",
  "payments:read": "Read payment status and receipts",
  "payments:manage": "Fail or expire payments",
  "projects:read": "View projects and their domains",
  "projects:write": "Create and edit projects, verify domains",
  "wallets:override": "Set custom receiving wallets, including Solana",
  "webhooks:manage": "Manage webhooks (live only)",
};
/** Ready-made choices, so nobody has to read every permission to start. */
export const presets: { id: string; title: string; note: string; permissions: Permission[] }[] = [
  { id: "app", title: "Run my app", note: "Create products and take payments", permissions: ["products:read", "products:write", "payments:create", "payments:read", "projects:read"] },
  { id: "checkout", title: "Checkout only", note: "Sell existing products", permissions: ["products:read", "payments:create", "payments:read"] },
  { id: "read", title: "Read only", note: "Reports and support tools", permissions: ["products:read", "payments:read", "projects:read"] },
  { id: "full", title: "Full access", note: "Everything, including wallets", permissions: [...permissions] },
];
export function needed(route: string, method: string): Permission[] | null {
  const read = method === "GET" || method === "HEAD";
  if (route === "/api/test" || route === "/api/me") return [];
  if (route === "/api/products/:id/checkout")
    return ["products:read", "payments:create"];
  if (route === "/api/products" || route === "/api/products/:id")
    return [read ? "products:read" : "products:write"];
  if (route === "/api/projects" || route.startsWith("/api/projects/:id"))
    return [read ? "projects:read" : "projects:write"];
  if (route === "/api/payments/create") return ["payments:create"];
  if ((route === "/api/payments" || route === "/api/payments/:id") && read) return ["payments:read"];
  if (route === "/api/payments/fail" || route === "/api/payments/expire")
    return ["payments:manage"];
  if (route.startsWith("/api/webhooks/")) return ["webhooks:manage"];
  return null;
}
