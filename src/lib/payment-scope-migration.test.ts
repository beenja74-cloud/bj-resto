import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL(
    "../../supabase/migrations/20261221004500_server_resolved_payment_scope.sql",
    import.meta.url,
  ),
  "utf8",
);

describe("frontera multi-tenant de terminales e intentos", () => {
  it("falla cerrado para lineage incompleto y requiere ambas claves", () => {
    expect(migration).toContain("where sucursal_id is null or tenant_id is null");
    expect(migration).toContain("alter column sucursal_id set not null");
    expect(migration).toContain("alter column tenant_id set not null");
  });

  it("delimita la idempotencia e impide usar una terminal de otra sucursal", () => {
    expect(migration).toContain("payment_intents_tenant_sucursal_client_key_uidx");
    expect(migration).toContain("pos_payment_intent_begin");
    expect(migration).toContain("pg_advisory_xact_lock");
    expect(migration).toContain("INTENTO_EXISTENTE: no se inició un segundo cobro");
    expect(migration).toContain("t.tenant_id = v_scope.tenant_id");
    expect(migration).toContain("t.sucursal_id = v_scope.sucursal_id");
    expect(migration).toContain("La clave de idempotencia ya fue usada para otro cobro");
  });

  it("rechaza movimientos si la sucursal está archivada, desactivada o no operativa", () => {
    expect(migration).toContain("public.pos_sucursal_operativa(p_sucursal_id)");
    expect(migration).toContain("public.pos_scope_operativo()");
    expect(migration).toContain("SUCURSAL_NO_OPERATIVA");
    expect(migration).toContain(
      "No se puede crear ni mover una terminal fuera de la sucursal operativa",
    );
  });

  it("no vuelve a iniciar la máquina al repetir una clave de idempotencia", () => {
    expect(migration).toContain("return query select v_intent.id, false, v_intent.status;");
    expect(migration).toContain("return query select v_intent.id, true, v_intent.status;");
  });

  it("protege lectura y escritura con la sucursal operativa resuelta por Postgres", () => {
    expect(migration).toContain("select * into v_scope from public.pos_scope_operativo()");
    expect(migration).toContain("p_sucursal_id = public.pos_actor_sucursal()");
    expect(migration).toContain("as restrictive for all to anon, authenticated");
    expect(migration).toContain("i.tenant_id = v_scope.tenant_id");
    expect(migration).toContain("i.sucursal_id = v_scope.sucursal_id");
  });
});
