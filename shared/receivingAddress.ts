import { getAddress, isAddress, zeroAddress } from "viem";

// Reject mixed-case addresses with an invalid checksum before normalizing.
export function parseReceivingAddress(input: unknown) {
  if (typeof input !== "string") return null;
  const value = input.trim();
  if (!isAddress(value, { strict: true }) || value === zeroAddress) return null;
  return getAddress(value);
}
