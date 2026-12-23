/** The server's own sentence from a failed request, without the status code or JSON around it. */
export function problemOf(error: unknown, fallback = "Something went wrong. Please try again."): string {
  const text = error instanceof Error ? error.message.replace(/^\d{3}:\s*/, "") : "";
  try {
    const { error: said } = JSON.parse(text);
    return typeof said === "string" && said ? said : fallback;
  } catch {
    // Anything that is not our JSON (a proxy page, a lost connection) says nothing useful to a merchant.
    return fallback;
  }
}
