import { tenantKey } from "@/lib/tenant-storage";

// Pairing belongs to this device and branch, never to a public profile row.
export function readPrintPairing(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(tenantKey("bjresto-print-pairing")) ?? "";
  } catch {
    return "";
  }
}
export function savePrintPairing(token: string): void {
  if (token.trim()) localStorage.setItem(tenantKey("bjresto-print-pairing"), token.trim());
  else localStorage.removeItem(tenantKey("bjresto-print-pairing"));
}
