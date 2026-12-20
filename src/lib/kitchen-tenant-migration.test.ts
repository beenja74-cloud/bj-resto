import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/20261220003000_enforce_kitchen_ticket_tenant_integrity.sql",
  "utf8",
);

describe("integridad de tenant de comandas de cocina", () => {
  it("valida que el pedido, la mesa y la comanda pertenezcan al mismo local", () => {
    expect(migration).toContain("public.pos_enforce_kitchen_ticket_tenant()");
    expect(migration).toContain("new.sucursal_id is distinct from v_order_sucursal");
    expect(migration).toContain("new.tenant_id is distinct from v_order_tenant");
    expect(migration).toContain("v_table_sucursal is distinct from v_order_sucursal");
    expect(migration).toContain("v_table_tenant is distinct from v_order_tenant");
    expect(migration).toContain("new.table_code");
  });

  it("aplica la validación en cada inserción y cambio de relación", () => {
    expect(migration).toContain(
      "before insert or update of order_id, table_code, sucursal_id, tenant_id",
    );
    expect(migration).toContain("using errcode = '42501'");
  });
});
