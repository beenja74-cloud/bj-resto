/* ============================================================
 * Enganche de la marca en el arranque de la app.
 *
 * Se monta una sola vez en la raíz: pinta al instante la copia guardada en el
 * navegador (sin parpadeo) y en cuanto responde la base aplica lo último que
 * dejó el equipo dueño.
 * ========================================================== */

import { useEffect, useState } from "react";
import { useStartupStyle } from "@/lib/startup-style-context";
import {
  MARCA_DEFECTO,
  MARCA_EVENT,
  aplicarMarca,
  fetchMarca,
  guardarCopia,
  marcaGuardada,
  type Marca,
  type ParFuentes,
  type Seccion,
} from "@/lib/marca";

const SESSION_KEY = "orderly-marca-synced";

/* Letras propias del restaurante abierto. Las fija su carta y las respeta el
 * enganche de la raíz, para que no se pisen entre sí. */
let fuentesLocal: ParFuentes | null = null;

export function fijarFuentesLocal(f: ParFuentes | null) {
  fuentesLocal = f;
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(MARCA_EVENT));
}

export function fuentesDelLocal(): ParFuentes | null {
  return fuentesLocal;
}

/** Zona del sistema según la dirección abierta. */
export function seccionDeRuta(pathname: string): Seccion {
  if (pathname === "/carta" || pathname === "/carta/") return "portada";
  if (pathname.startsWith("/carta/") || pathname.startsWith("/c/")) return "carta";
  return "panel";
}

/**
 * Aplica la marca guardada en cualquier pantalla. `fuentes` permite que un
 * restaurante imponga su propia tipografía en su carta.
 */
export function useMarcaGlobal(seccion: Seccion, fuentes?: ParFuentes | null) {
  const startup = useStartupStyle();
  useEffect(() => {
    const pintar = () =>
      aplicarMarca(marcaGuardada() ?? startup?.marca ?? MARCA_DEFECTO, {
        seccion,
        fuentes: fuentes ?? fuentesLocal,
      });
    pintar();

    // El interruptor claro/oscuro vuelve a calcular fondo y texto.
    const alCambiarTema = () => pintar();
    const alCambiarMarca = () => pintar();
    window.addEventListener("orderly-theme-change", alCambiarTema);
    window.addEventListener(MARCA_EVENT, alCambiarMarca);

    let cancelado = false;
    let sincronizada = false;
    try {
      sincronizada = sessionStorage.getItem(SESSION_KEY) === "1";
    } catch {
      /* sin almacenamiento seguimos consultando */
    }

    if (!sincronizada && !startup) {
      void fetchMarca().then((m) => {
        if (cancelado || !m) return;
        try {
          sessionStorage.setItem(SESSION_KEY, "1");
        } catch {
          /* ignorado */
        }
        guardarCopia(m);
        aplicarMarca(m, { seccion, fuentes: fuentes ?? fuentesLocal });
        window.dispatchEvent(new CustomEvent(MARCA_EVENT, { detail: m }));
      });
    }

    return () => {
      cancelado = true;
      window.removeEventListener("orderly-theme-change", alCambiarTema);
      window.removeEventListener(MARCA_EVENT, alCambiarMarca);
    };
    // `fuentes` se compara por contenido para no repintar en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seccion, fuentes?.titulos, fuentes?.texto, startup]);
}

/** La marca vigente (para el logo y otros detalles de pantalla). */
export function useMarca(): Marca {
  const startup = useStartupStyle();
  const [marca, setMarca] = useState<Marca>(startup?.marca ?? MARCA_DEFECTO);

  useEffect(() => {
    setMarca(marcaGuardada() ?? startup?.marca ?? MARCA_DEFECTO);
    const alCambiar = (e: Event) => {
      const detalle = (e as CustomEvent).detail as Marca | undefined;
      setMarca(detalle ?? marcaGuardada() ?? startup?.marca ?? MARCA_DEFECTO);
    };
    window.addEventListener(MARCA_EVENT, alCambiar);
    return () => window.removeEventListener(MARCA_EVENT, alCambiar);
  }, [startup]);

  return marca;
}
