export const permissions = [
  "products:read",
  "products:write",
  "payments:create",
  "payments:read",
  "payments:manage",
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
  "wallets:override": "Set custom receiving wallets, including Solana",
  "webhooks:manage": "Manage workspace webhooks (live only)",
};
export function needed(route: string, method: string): Permission[] | null {
  const read = method === "GET" || method === "HEAD";
  if (route === "/api/test") return [];
  if (route === "/api/products/:id/checkout")
    return ["products:read", "payments:create"];
  if (route === "/api/products" || route === "/api/products/:id")
    return [read ? "products:read" : "products:write"];
  if (route === "/api/payments/create") return ["payments:create"];
  if (route === "/api/payments/:id" && read) return ["payments:read"];
  if (route === "/api/payments/fail" || route === "/api/payments/expire")
    return ["payments:manage"];
  if (route.startsWith("/api/webhooks/")) return ["webhooks:manage"];
  return null;
}
