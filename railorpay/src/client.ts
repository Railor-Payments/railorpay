export interface PingResponse {
  status: string;
  timestamp: string;
  version?: string;
}

/** A request the server refused. `message` is its explanation, `status` the HTTP status, `body` the full answer. */
export class RailorPayError extends Error {
  constructor(readonly status: number, readonly body: unknown) {
    const { error, message } = (body && typeof body === "object" ? body : {}) as { error?: unknown; message?: unknown };
    const reason = [error, message].find(text => typeof text === "string" && text);
    super("HTTP " + status + (reason ? ": " + reason : ""));
    this.name = "RailorPayError";
  }
}

export class RailorPayClient {
  private baseUrl: string;
  constructor(private apiKey: string, baseUrl = "https://pay.railor.xyz") {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  async request<T = any>(path: string, options: RequestInit = {}): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${this.apiKey}`,
        ...(options.headers || {})
      }
    });

    if (!res.ok) {
      const text = await res.text();
      let body: unknown = text;
      try { body = JSON.parse(text); } catch { /* A proxy may answer in plain text. */ }
      throw new RailorPayError(res.status, body);
    }

    return res.json() as Promise<T>;
  }

  /**
   * Ping the RailorPay API to verify connectivity
   * @returns Promise with status and timestamp
   */
  async ping(): Promise<PingResponse> {

    try {
      const res = await fetch(`${this.baseUrl}/api/health`, {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${this.apiKey}`,
        }
      });

      if (res.ok) return await res.json() as PingResponse;

      return {
        status: "error",
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      return {
        status: "error",
        timestamp: new Date().toISOString()
      };
    }
  }
}
