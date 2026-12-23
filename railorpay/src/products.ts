import { RailorPayClient } from "./client";

export interface ProductInput {
  name: string;
  price: string;
  description?: string;
  image?: string | null;
  destination?: "USDC" | "USDC_BASE" | "USDC_SOLANA" | "EURC";
  solanaWallet?: string | null;
  active?: boolean;
  /** Project to sell it under. A project key fills this in by itself. */
  projectId?: string | null;
}
export interface Product extends ProductInput {
  id: string;
  mode: "test" | "live";
  createdAt: string;
}
export class Products {
  constructor(private client: RailorPayClient) {}
  create(data: ProductInput) {
    return this.client.request<Product>("/api/products", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }
  list(limit = 50, offset = 0, projectId?: string) {
    return this.client.request<{ items: Product[] }>(
      "/api/products?limit=" + limit + "&offset=" + offset + (projectId ? "&projectId=" + encodeURIComponent(projectId) : ""),
    );
  }
  get(id: string) {
    return this.client.request<Product>(
      "/api/products/" + encodeURIComponent(id),
    );
  }
  update(id: string, data: Partial<ProductInput>) {
    return this.client.request<Product>(
      "/api/products/" + encodeURIComponent(id),
      { method: "PATCH", body: JSON.stringify(data) },
    );
  }
  archive(id: string) {
    return this.update(id, { active: false });
  }
  checkout(
    id: string,
    options: {
      quantity?: number;
      customerEmail?: string;
      idempotencyKey?: string;
    } = {},
  ) {
    return this.client.request<{
      id: string;
      checkout_url: string;
      amount: string;
      currency: string;
      status: string;
    }>("/api/products/" + encodeURIComponent(id) + "/checkout", {
      method: "POST",
      body: JSON.stringify(options),
    });
  }
}
