export interface PingResponse {
  status: string;
  timestamp: string;
  version?: string;
}

export class RailorPayClient {
  constructor(
    private apiKey: string,
    private baseUrl = "https://pay.railor.xyz"
  ) { }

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
      const errorText = await res.text();
      throw new Error(errorText || `HTTP ${res.status}: ${res.statusText}`);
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
