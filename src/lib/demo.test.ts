import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  demoAccesoUrl,
  textoCredencialesDemo,
  whatsappConfirmacionUrl,
  whatsappSolicitudUrl,
  type DemoConfirmada,
  type DemoSolicitud,
} from "@/lib/demo";

const demoConfirmada: DemoConfirmada = {
  id: "demo-1",
  correo: "dueno@cafe.cl",
  clave: "ABCD-1234-EFGH",
  nombre: "Camila",
  negocio: "Café QA",
  sucursal: "Casa matriz",
  telefono: "+56 9 9999 9999",
  slug: "cafe-qa-1234",
  demo_desde: "2026-09-10",
  demo_hasta: "2026-09-16",
  estado: "confirmado",
};

const solicitud: Pick<DemoSolicitud, "telefono" | "nombre" | "negocio"> = {
  telefono: "+56 9 9999 9999",
  nombre: "Camila",
  negocio: "Café QA",
};

describe("flujo de demo por WhatsApp", () => {
  beforeEach(() => {
    vi.stubGlobal("window", { location: { origin: "https://bjresto.test" } });
  });

  it("genera un enlace de acceso sin credenciales en la URL", () => {
    const url = demoAccesoUrl();
    expect(url).toBe("https://bjresto.test/acceso");
    expect(url).not.toContain("dueno@cafe.cl");
    expect(url).not.toContain("ABCD-1234-EFGH");
  });

  it("prepara un mensaje de revisión para WhatsApp del prospecto", () => {
    const url = whatsappSolicitudUrl(solicitud);
    expect(url).toContain("wa.me/56999999999");
    expect(decodeURIComponent(url ?? "")).toContain("te confirmará por este medio");
  });

  it("prepara la entrega de 7 días con accesos de roles adicionales", () => {
    const url = whatsappConfirmacionUrl(demoConfirmada);
    const texto = decodeURIComponent(url ?? "");
    expect(texto).toContain("7 días sin compromiso");
    expect(texto).not.toContain("Correo: dueno@cafe.cl");
    expect(texto).not.toContain("ABCD-1234-EFGH");
    expect(texto).toContain("garzones, cocina, caja o encargados");
  });

  it("mantiene las credenciales fuera de la solicitud pública", () => {
    const texto = textoCredencialesDemo(demoConfirmada);
    expect(texto).toContain("ABCD-1234-EFGH");
    expect(texto).toContain("Demo BJresto confirmada");
  });

  it("no genera WhatsApp si falta un número utilizable", () => {
    expect(whatsappSolicitudUrl({ ...solicitud, telefono: "123" })).toBeNull();
    expect(whatsappConfirmacionUrl({ ...demoConfirmada, telefono: "123" })).toBeNull();
  });
});
