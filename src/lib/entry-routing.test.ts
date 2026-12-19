import { describe, expect, it } from "vitest";
import { DEFAULT_VIEWS, type AppRole, type AppSession } from "./access";
import {
  canLeaveWorkplace,
  chooseEntryLocal,
  entryContinuationUrl,
  entryDestination,
  entryUrl,
} from "./entry-routing";

const session = (role: AppRole): AppSession => ({
  kind: role === "admin" ? "admin" : "staff",
  id: "test",
  name: "Test",
  role,
  views: DEFAULT_VIEWS[role],
});

describe("entry destinations", () => {
  it("sends a waiter to tables", () =>
    expect(entryDestination(session("garzon"))).toBe("/app/mesas"));
  it("sends kitchen staff to kitchen", () =>
    expect(entryDestination(session("cocina"))).toBe("/cocina"));
  it("sends a shift manager to tables", () =>
    expect(entryDestination(session("encargado"))).toBe("/app/mesas"));
  it("sends a local chief to the summary", () =>
    expect(entryDestination(session("admin"))).toBe("/dashboard"));
  it("falls back to an allowed screen", () =>
    expect(entryDestination({ ...session("encargado"), views: ["caja"] })).toBe("/caja"));
  it("rejects external redirects", () => {
    for (const path of ["https://example.com", "//example.com", "/\\example.com", "/\ncocina"])
      expect(entryDestination(session("cocina"), path)).toBe("/cocina");
  });
  it("rejects a forbidden return screen", () =>
    expect(entryDestination(session("cocina"), "/caja")).toBe("/cocina"));
  it("removes foreign branch parameters from a permitted return", () =>
    expect(entryDestination(session("garzon"), "/pedido/mesa-1?sucursal=otro")).toBe(
      "/pedido/mesa-1",
    ));
});

describe("verified local selection", () => {
  const locals = [
    { slug: "local-a", nombre: "Local A" },
    { slug: "local-b", nombre: "Local B" },
  ];
  it("chooses the hinted local only among verified assignments", () =>
    expect(chooseEntryLocal(locals, "local-b")?.slug).toBe("local-b"));
  it("does not choose a foreign local", () => expect(chooseEntryLocal(locals, "ajeno")).toBeNull());
  it("does not invent an assignment", () => expect(chooseEntryLocal([], "local-a")).toBeNull());
  it("requires a choice for multiple assignments", () =>
    expect(chooseEntryLocal(locals)).toBeNull());
  it("automatically chooses the unique assignment", () =>
    expect(chooseEntryLocal(locals.slice(0, 1))?.slug).toBe("local-a"));
  it("keeps staff QR separate from customer QR", () =>
    expect(entryUrl("/ingreso", "local-a")).toBe("/ingreso?sucursal=local-a"));
});
describe("pending workplace operations", () => {
  it("blocks switching with an unsent operation", () =>
    expect(canLeaveWorkplace(1, false)).toBe(false));
  it("blocks switching during synchronization", () =>
    expect(canLeaveWorkplace(0, true)).toBe(false));
  it("allows switching only when synchronized", () =>
    expect(canLeaveWorkplace(0, false)).toBe(true));
});

describe("resuming an existing session", () => {
  it("keeps the chief's requested screen while revalidating the local", () => {
    expect(entryContinuationUrl(session("admin"), "local-a", "/caja")).toBe(
      "/auth?sucursal=local-a&volver=%2Fcaja",
    );
  });
  it("resumes staff in the verified local rather than the link's local", () => {
    expect(
      entryContinuationUrl(
        { ...session("garzon"), sucursalSlug: "local-a" },
        "local-b",
        "/pedido/mesa-1?sucursal=local-b",
      ),
    ).toBe("/pedido/mesa-1?sucursal=local-a");
  });
  it("does not resume staff on a forbidden screen", () => {
    expect(
      entryContinuationUrl({ ...session("cocina"), sucursalSlug: "local-a" }, "local-b", "/caja"),
    ).toBe("/cocina?sucursal=local-a");
  });
});
