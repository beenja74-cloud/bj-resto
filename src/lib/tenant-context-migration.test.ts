import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const migration = readFileSync(
  resolve(
    process.cwd(),
    "supabase/migrations/20260925021500_harden_pos_api_context_branch_scope.sql",
  ),
  "utf8",
);

describe("contrato de aislamiento de pos_api_contexto", () => {
  it("exige que el turno y el staff pertenezcan a la sucursal resuelta", () => {
    expect(migration).toContain("ss.sucursal_id = s.id");
    expect(migration).toContain("st.sucursal_id = s.id");
    expect(migration).toContain("ss.token_hash = public.pos_hash_token(p_token)");
    expect(migration).toContain("SUCURSAL_NO_AUTORIZADA");
  });

  it("cierra la ejecución anónima de la RPC de contexto", () => {
    expect(migration).toContain(
      "revoke execute on function public.pos_api_contexto(text, text, text) from anon",
    );
    expect(migration).toContain(
      "grant execute on function public.pos_api_contexto(text, text, text) to authenticated, service_role",
    );
  });
});
