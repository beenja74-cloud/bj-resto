import { z } from "zod";

/** Contrato de entrada del endpoint server-side de cobros de terminal. */
export const terminalChargeSchema = z.object({
  provider: z.literal("mercadopago"),
  deviceId: z.string().trim().min(1).max(160),
  mode: z.string().trim().max(40).optional(),
  amount: z.number().finite().positive().max(100_000_000),
  tip: z.number().finite().min(0).max(100_000_000).optional(),
  reference: z.string().trim().max(240).optional(),
  clientKey: z.string().trim().min(8).max(160).optional(),
});

export type TerminalChargeInput = z.infer<typeof terminalChargeSchema>;

export function jsonBodyTooLarge(request: Request, maxBytes: number): boolean {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  return Number.isFinite(contentLength) && contentLength > maxBytes;
}
