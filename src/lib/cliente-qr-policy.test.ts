import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL("../../supabase/migrations/20261226010000_pos_cliente_qr_garzon.sql", import.meta.url),
  "utf8",
);

describe("política del reconocimiento QR", () => {
  it("usa sólo la sucursal actual y la capacidad caja_propia", () => {
    expect(migration).toContain("pos_cliente_qr_buscar");
    expect(migration).toContain("c.sucursal_id = v_sucursal");
    expect(migration).toContain("'caja_propia'");
    expect(migration).toContain("'admin'");
    expect(migration).toContain("revoke all on function public.pos_cliente_qr_buscar(text)");
    expect(migration).toContain(
      "grant execute on function public.pos_cliente_qr_buscar(text) to authenticated",
    );
    expect(migration).not.toContain(
      "grant execute on function public.pos_cliente_qr_buscar(text) to anon",
    );
  });
});
