import { describe, expect, it } from "vitest";
import * as saas from "@/lib/saas";
import * as nucleo from "@/lib/saas/nucleo";
import * as equipo from "@/lib/saas/equipo";
import * as publico from "@/lib/saas/publico";
import * as planes from "@/lib/saas/planes";
import * as cuentas from "@/lib/saas/cuentas";
import * as registros from "@/lib/saas/registros";
import * as accesos from "@/lib/saas/accesos";

/**
 * Fase 6: `@/lib/saas` quedó como barrel de los dominios de administración.
 * Esta prueba evita que una exportación se pierda o se duplique entre
 * dominios al mover código (dos `export *` con el mismo nombre se anulan).
 */
describe("barrel @/lib/saas", () => {
  const dominios = { nucleo, equipo, publico, planes, cuentas, registros, accesos };

  it("reexporta todo lo de cada dominio", () => {
    for (const [nombre, mod] of Object.entries(dominios)) {
      for (const key of Object.keys(mod)) {
        expect(saas, `${nombre}.${key}`).toHaveProperty(key);
      }
    }
  });

  it("ningún nombre se exporta desde dos dominios", () => {
    const visto = new Map<string, string>();
    for (const [nombre, mod] of Object.entries(dominios)) {
      for (const key of Object.keys(mod)) {
        expect(visto.get(key), `${key} en ${nombre}`).toBeUndefined();
        visto.set(key, nombre);
      }
    }
  });

  it("mantiene las funciones clave del panel", () => {
    for (const fn of [
      "fetchEstado",
      "fetchPanel",
      "crearSucursal",
      "fetchEquipo",
      "crearEmpleado",
      "guardarPlan",
      "fetchCuentasPanel",
      "fetchSaasLogs",
      "crearAcceso",
      "puedeOperar",
    ]) {
      expect(typeof (saas as Record<string, unknown>)[fn]).toBe("function");
    }
  });
});
