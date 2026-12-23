import { RailorPayClient } from "./client";

export interface WebhookSubscription {
  id: string;
  url: string;
  events: string[];
  active: boolean;
  projectId: string | null;
  createdAt: string;
}
/** Needs a live key with webhooks:manage. */
export class Webhooks {
  constructor(private client: RailorPayClient) {}
  /** The signing secret is in this answer only. Store it on your server. */
  create(data: { url: string; events: string[]; projectId?: string | null }) {
    return this.client.request<WebhookSubscription & { secret: string }>("/api/webhooks/subscriptions", { method: "POST", body: JSON.stringify(data) });
  }
  list() {
    return this.client.request<WebhookSubscription[]>("/api/webhooks/subscriptions");
  }
  remove(id: string) {
    return this.client.request<unknown>("/api/webhooks/subscriptions/" + encodeURIComponent(id), { method: "DELETE" });
  }
}
