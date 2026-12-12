const formatInteger = new Intl.NumberFormat("en-US");
export const tokenAmountPattern = /^\d+(?:\.\d{1,6})?$/;

export function formatTokenAmount(amount: string) {
  if (!tokenAmountPattern.test(amount)) return "—";
  const [whole, fraction = ""] = amount.split(".");
  return `${formatInteger.format(BigInt(whole))}.${fraction.replace(/0+$/, "").padEnd(2, "0")}`;
}

export function shortAddress(address?: string | null) {
  return address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "";
}
