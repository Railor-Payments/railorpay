const MODE_KEY = "railor_pay_test_mode";
const EXPLICIT_KEY = "railor_pay_test_mode_explicit";
const LEGACY_MODE_KEY = "arcpaykit_test_mode";
const LEGACY_EXPLICIT_KEY = "arcpaykit_test_mode_explicit";

export function readTestModePreference(): boolean | null {
  if (typeof window === "undefined") return null;
  const value = localStorage.getItem(MODE_KEY) ?? localStorage.getItem(LEGACY_MODE_KEY);
  if (value === null) return null;
  return value === "true";
}

export function writeTestModePreference(value: boolean) {
  localStorage.setItem(MODE_KEY, String(value));
  localStorage.setItem(LEGACY_MODE_KEY, String(value));
}

export function readTestModeExplicit(): boolean {
  return localStorage.getItem(EXPLICIT_KEY) === "true" || localStorage.getItem(LEGACY_EXPLICIT_KEY) === "true";
}

export function writeTestModeExplicit() {
  localStorage.setItem(EXPLICIT_KEY, "true");
  localStorage.setItem(LEGACY_EXPLICIT_KEY, "true");
}