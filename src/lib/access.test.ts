import { describe, expect, it } from "vitest";
import {
  DEFAULT_VIEWS,
  VIEWS,
  can,
  canView,
  cajaMode,
  canOperateTable,
  inventoryMode,
  normalizeViews,
  type AppRole,
  type AppSession,
} from "./access";

const session = (role: AppRole, views = DEFAULT_VIEWS[role]): AppSession => ({
  kind: role === "admin" ? "admin" : "staff",
  id: role,
  name: role,
  role,
  views,
});

describe("role and view permissions", () => {
  it("normalizes legacy view aliases without granting unknown views", () => {
    expect(normalizeViews(["finanzas", "finanzas_local", "cocina", "cocina", "no_existe"])).toEqual(
      ["finanzas_sucursal", "cocina"],
    );
  });

  it("keeps the expected landing destination permissions for each role", () => {
    expect(VIEWS.every((view) => canView(session("admin"), view.key))).toBe(true);
    expect(canView(session("encargado"), "caja")).toBe(true);
    expect(canView(session("encargado"), "finanzas_sucursal")).toBe(false);
    expect(canView(session("garzon"), "caja_propia")).toBe(true);
    expect(canView(session("garzon"), "caja")).toBe(false);
    expect(canView(session("cocina"), "cocina")).toBe(true);
    expect(canView(session("cocina"), "inventario_ver")).toBe(true);
    expect(canView(session("cocina"), "inventario")).toBe(false);
  });

  it("does not let assigned views exceed the role ceiling", () => {
    const allViews = VIEWS.map((view) => view.key);
    expect(canView(session("garzon", allViews), "finanzas_sucursal")).toBe(false);
    expect(canView(session("cocina", allViews), "menu")).toBe(false);
    expect(canView(session("encargado", allViews), "logs")).toBe(false);
  });

  it("keeps sensitive capabilities aligned with the visible view", () => {
    expect(cajaMode(session("encargado"))).toBe("full");
    expect(cajaMode(session("garzon"))).toBe("own");
    expect(cajaMode(session("cocina"))).toBe("none");
    expect(inventoryMode(session("encargado"))).toBe("edit");
    expect(inventoryMode(session("cocina"))).toBe("view");
    expect(can(session("garzon"), "finanzas_sucursal")).toBe(false);
    expect(can(session("cocina"), "inventario_editar")).toBe(false);
  });

  it("allows every authenticated operational role to create tables", () => {
    expect(can(session("admin"), "mesas_crear")).toBe(true);
    expect(can(session("encargado"), "mesas_crear")).toBe(true);
    expect(can(session("garzon"), "mesas_crear")).toBe(true);
    expect(can(session("cocina"), "mesas_crear")).toBe(true);
    expect(can(null, "mesas_crear")).toBe(false);
  });

  it("lets the platform superadmin operate any table", () => {
    const admin = { ...session("cocina"), platformRole: "superadmin" as const };
    expect(canOperateTable(admin, { waiterId: "otro-garzon" })).toBe(true);
  });
});
