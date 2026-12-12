/** Absolute links issued to customers must resolve to the configured gateway. */
export function publicOrigin(): string {
  return new URL(process.env.BASE_URL || "https://pay.railor.xyz").origin;
}
