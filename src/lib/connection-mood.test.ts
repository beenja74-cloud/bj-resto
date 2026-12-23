import { describe, expect, it } from "vitest";

import { connectionMessage, pickHeadline } from "@/lib/connection-mood";
import { computeSignal, SLOW_MEDIAN_MS } from "@/lib/signal-quality";

const BASE = {
  browserOnline: true,
  online: true,
  pending: 0,
  syncing: false,
  blocked: 0,
  slow: false,
  justSynced: false,
};

describe("avisos de conexión con buen ánimo", () => {
  it("todo bien: no muestra nada", () => {
    expect(connectionMessage(BASE).mood).toBe("ok");
  });

  it("sin internet: titular amable y explicación de que todo queda guardado", () => {
    const m = connectionMessage({ ...BASE, browserOnline: false, online: false, pending: 2 });
    expect(m.mood).toBe("offline");
    expect(m.headline.length).toBeGreaterThan(0);
    expect(m.detail).toMatch(/queda guardado/);
    expect(m.detail).toMatch(/2 cambios guardados/);
  });

  it("wifi sin salida al servidor se distingue de no tener internet", () => {
    expect(connectionMessage({ ...BASE, online: false }).mood).toBe("unreachable");
  });

  it("señal lenta avisa sin pedir repetir nada", () => {
    const m = connectionMessage({ ...BASE, slow: true });
    expect(m.mood).toBe("slow");
    expect(m.detail).toMatch(/No repitas/);
  });

  it("los rechazos del servidor van primero y sin humor", () => {
    const m = connectionMessage({ ...BASE, browserOnline: false, online: false, blocked: 1 });
    expect(m.mood).toBe("blocked");
    expect(m.headline).toBe("1 envío necesita tu revisión");
  });

  it("al volver la señal celebra", () => {
    expect(connectionMessage({ ...BASE, justSynced: true }).mood).toBe("back");
  });

  it("el titular rota por ventana de tiempo y es estable dentro de ella", () => {
    const list = ["a", "b", "c"];
    expect(pickHeadline(list, 0)).toBe("a");
    expect(pickHeadline(list, 11_999)).toBe("a");
    expect(pickHeadline(list, 12_000)).toBe("b");
  });
});

describe("calidad de señal", () => {
  const now = 1_000_000;
  it("necesita varias muestras lentas para avisar", () => {
    expect(computeSignal([{ at: now, ms: 9000 }], now).slow).toBe(false);
    const lentas = [1, 2, 3].map((i) => ({ at: now - i, ms: SLOW_MEDIAN_MS + 500 }));
    expect(computeSignal(lentas, now).slow).toBe(true);
  });

  it("ignora muestras viejas", () => {
    const viejas = [1, 2, 3].map((i) => ({ at: now - 200_000 - i, ms: 9000 }));
    expect(computeSignal(viejas, now)).toEqual({ slow: false, medianMs: null });
  });

  it("la red 2G informada por el navegador cuenta como lenta", () => {
    expect(computeSignal([], now, true).slow).toBe(true);
  });
});
