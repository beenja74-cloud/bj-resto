import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  agendaEventSchema,
  agendaGroups,
  flyerImagePathSchema,
  httpsLinkSchema,
  reservationSchema,
  type AgendaEvent,
} from "./local-agenda";
const event: AgendaEvent = {
  id: "00000000-0000-4000-8000-000000000001",
  titulo: "Noche DJ",
  tipo: "dj",
  descripcion: "Música en vivo",
  inicio: "2099-01-01T20:00:00Z",
  fin: "2099-01-02T02:00:00Z",
  flyer: "https://example.com/flyer",
  flyer_imagen: "",
  publicado: true,
};
const booking = {
  slug: "cafe-a",
  requestId: event.id,
  nombre: "Cliente de prueba",
  telefono: "+56912345678",
  email: "",
  fecha: event.inicio,
  personas: 2,
  notas: "",
  consentimiento: true,
};
describe("agenda y reservas del local", () => {
  it("admite promociones 2x1, DJs y calendario de comidas", () => {
    for (const tipo of ["promocion", "dj", "comida", "evento"])
      expect(agendaEventSchema.safeParse({ ...event, tipo }).success).toBe(true);
  });
  it("rechaza eventos que terminan antes de empezar", () =>
    expect(agendaEventSchema.safeParse({ ...event, fin: "2098-01-01T00:00:00Z" }).success).toBe(
      false,
    ));
  it("admite links de flyer seguros y rechaza scripts y credenciales", () => {
    expect(httpsLinkSchema.safeParse(event.flyer).success).toBe(true);
    for (const flyer of [
      "javascript:alert(1)",
      "http://example.com",
      "https://user:pass@example.com",
    ])
      expect(httpsLinkSchema.safeParse(flyer).success).toBe(false);
  });
  it("acepta rutas de imágenes por sucursal y rechaza URL, traversal y formatos no permitidos", () => {
    const path = "cafe-a/00000000-0000-4000-8000-000000000001.webp";
    expect(flyerImagePathSchema.safeParse(path).success).toBe(true);
    expect(agendaEventSchema.safeParse({ ...event, flyer_imagen: path }).success).toBe(true);
    for (const image of [
      "https://example.com/flyer.webp",
      "../cafe-a/00000000-0000-4000-8000-000000000001.webp",
      "cafe-a/00000000-0000-4000-8000-000000000001.svg",
    ])
      expect(flyerImagePathSchema.safeParse(image).success).toBe(false);
  });
  it("agrupa y ordena comidas y eventos en el calendario del local", () => {
    const groups = agendaGroups([event, { ...event, id: "b", inicio: "2099-01-01T18:00:00Z" }]);
    expect(Object.keys(groups)).toHaveLength(1);
    expect(Object.values(groups)[0]?.map((v) => v.id)).toEqual(["b", event.id]);
  });
  it("acepta reserva con datos mínimos y consentimiento", () =>
    expect(reservationSchema.safeParse(booking).success).toBe(true));
  it("rechaza reserva sin autorización de datos", () =>
    expect(reservationSchema.safeParse({ ...booking, consentimiento: false }).success).toBe(false));
  it("rechaza fechas pasadas y personas fuera de rango", () => {
    for (const change of [
      { fecha: "2000-01-01T00:00:00Z" },
      { personas: 0 },
      { personas: 51 },
      { telefono: "123" },
    ])
      expect(reservationSchema.safeParse({ ...booking, ...change }).success).toBe(false);
  });
  it("contrato SQL mantiene reservas privadas, pendientes e idempotentes y verifica sucursal", () => {
    const sql = readFileSync("docs/reference/local-agenda-reservas.sql", "utf8");
    expect(sql).toContain("estado text not null default 'pendiente'");
    expect(sql).toContain("unique(sucursal_id,request_id)");
    expect(sql).toContain("tenant_rls_can_access(v)");
    expect(sql).toContain("where id=p_id and sucursal_id=v and estado='pendiente'");
    expect(sql).toContain("revoke all on public.local_reservas from public,anon,authenticated");
  });
  it("migra flyers con bucket público de lectura y escritura limitada por agenda y sucursal", () => {
    const sql = readFileSync(
      "supabase/migrations/20261224040000_local_evento_flyer_storage.sql",
      "utf8",
    );
    expect(sql).toContain("'landing-flyers'");
    expect(sql).toContain("BUCKET_LANDING_FLYERS_CONFIGURACION_INESPERADA");
    expect(sql).not.toContain("on conflict (id) do update");
    expect(sql).toContain("public.local_agenda_admin_branch(v_slug)");
    expect(sql).toContain("create policy landing_flyers_insert_authorized on storage.objects");
    expect(sql).toContain("create policy landing_flyers_delete_authorized on storage.objects");
    expect(sql).toContain("public.local_evento_guardar_flyer(text, jsonb) to authenticated");
  });
});
