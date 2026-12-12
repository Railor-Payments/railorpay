/**
 * Core Error Handling
 */

export function normalizeError(error: unknown): { error: string; message?: string; details?: unknown } {
  if (error instanceof Error) {
    return {
      error: error.name || "Error",
      message: error.message,
      details: process.env.NODE_ENV === "development" ? error.stack : undefined,
    };
  }

  return {
    error: "UnknownError",
    message: String(error),
  };
}
