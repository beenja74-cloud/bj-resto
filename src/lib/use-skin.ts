import { useCallback, useEffect, useState } from "react";
import { useStartupStyle } from "@/lib/startup-style-context";

/**
 * Estilo visual de la app ("skin"). Se aplica como clase en <html> y sólo
 * cambia apariencia: bordes, sombras, transparencias y redondeos.
 *
 * La elección es del local completo: se guarda en la base y todas las
 * pantallas (incluida la carta pública) la toman. La copia en el navegador
 * permite abrir con el estilo correcto al instante y sin internet.
 */
export type Skin = "neobrutal" | "glass" | "spatial" | "skeuo-tech";

export const SKINS: { value: Skin; label: string; hint: string }[] = [
  { value: "neobrutal", label: "Comic Neo", hint: "Bordes marcados y sombras sólidas" },
  { value: "glass", label: "Vidrio", hint: "Superficies translúcidas y difuminadas" },
  { value: "spatial", label: "Spatial", hint: "Relieve suave, estilo neumorfismo" },
  {
    value: "skeuo-tech",
    label: "Tech Skeuo",
    hint: "Texturas técnicas, relieve y paneles metálicos",
  },
];

const STORAGE_KEY = "orderly-skin";
const SESSION_KEY = "orderly-skin-synced";
const EVENT = "orderly-skin-change";
const CLASS: Record<Skin, string> = {
  neobrutal: "",
  glass: "skin-glass",
  spatial: "skin-spatial",
  "skeuo-tech": "skin-skeuo-tech",
};

function isSkin(value: unknown): value is Skin {
  return (
    value === "neobrutal" || value === "glass" || value === "spatial" || value === "skeuo-tech"
  );
}

export function applySkin(skin: Skin) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  Object.values(CLASS).forEach((cls) => cls && root.classList.remove(cls));
  const next = CLASS[skin];
  if (next) root.classList.add(next);
}

function readCached(): Skin {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isSkin(stored)) return stored;
  } catch {
    // ignore storage errors
  }
  return "neobrutal";
}

function cache(skin: Skin) {
  try {
    localStorage.setItem(STORAGE_KEY, skin);
  } catch {
    // ignore storage errors
  }
}

/**
 * Aplica el estilo guardado del local en cualquier pantalla, incluida la
 * carta pública. Se monta una sola vez en la raíz de la app.
 */
export function useSharedSkin(initial?: { skin: Skin; modo: "light" | "dark" }) {
  useEffect(() => {
    if (initial) {
      cache(initial.skin);
      applySkin(initial.skin);
      document.documentElement.classList.toggle("dark", initial.modo === "dark");
      try {
        localStorage.setItem("orderly-theme", initial.modo);
        sessionStorage.setItem(SESSION_KEY, "1");
      } catch {
        /* storage blocked */
      }
      return;
    }
    applySkin(readCached());
    let cancelled = false;
    // Si ya se consultó en esta sesión, se usa la copia local: la pantalla
    // abre con el estilo correcto al instante y sin esperar la red.
    try {
      if (sessionStorage.getItem(SESSION_KEY) === "1") return;
    } catch {
      // ignore storage errors
    }
    const idle =
      typeof window !== "undefined" && "requestIdleCallback" in window
        ? (cb: () => void) =>
            (
              window as unknown as { requestIdleCallback: (c: () => void, o?: unknown) => number }
            ).requestIdleCallback(cb, { timeout: 1200 })
        : (cb: () => void) => window.setTimeout(cb, 300);
    idle(() => {
      if (cancelled) return;
      void (async () => {
        // Manda lo que eligió el equipo dueño del servicio; si todavía no hay
        // nada guardado ahí, se usa lo del local.
        const { fetchEstiloGlobal } = await import("@/lib/saas-estilo");
        const global = await fetchEstiloGlobal();
        let skin = global.skin;
        if (!skin) {
          const { fetchAppStyle } = await import("@/lib/app-style");
          skin = (await fetchAppStyle()).skin;
        }
        try {
          sessionStorage.setItem(SESSION_KEY, "1");
        } catch {
          // ignore storage errors
        }
        if (cancelled) return;
        if (global.modo) {
          try {
            localStorage.setItem("orderly-theme", global.modo);
          } catch {
            // ignore storage errors
          }
          document.documentElement.classList.toggle("dark", global.modo === "dark");
          window.dispatchEvent(new CustomEvent("orderly-theme-change", { detail: global.modo }));
        }
        if (!skin) return;
        cache(skin);
        applySkin(skin);
        window.dispatchEvent(new CustomEvent(EVENT, { detail: skin }));
      })();
    });
    return () => {
      cancelled = true;
    };
  }, [initial]);
}

export function useSkin() {
  const startup = useStartupStyle();
  const [skin, setSkinState] = useState<Skin>(startup?.skin ?? "neobrutal");
  const [mounted, setMounted] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  useEffect(() => {
    setMounted(true);
    const initial = startup?.skin ?? readCached();
    setSkinState(initial);
    applySkin(initial);

    const onChange = (e: Event) => {
      const next = (e as CustomEvent).detail;
      if (isSkin(next)) setSkinState(next);
    };
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, [startup?.skin]);

  const setSkin = useCallback(
    (next: Skin) => {
      const previous = skin;
      setSkinState(next);
      applySkin(next);
      cache(next);
      setSaveState("saving");
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
      }
      // Queda guardado para todo el servicio (la base sólo acepta al equipo
      // dueño); si no tiene permiso, se guarda al menos para este local.
      void (async () => {
        const { guardarEstiloGlobal } = await import("@/lib/saas-estilo");
        const ok = await guardarEstiloGlobal({ skin: next });
        if (!ok) {
          const { saveAppStyle } = await import("@/lib/app-style");
          if (!(await saveAppStyle({ skin: next }))) throw new Error("STYLE_SAVE_FAILED");
        }
        setSaveState("saved");
        window.dispatchEvent(new CustomEvent("orderly-style-saved"));
      })().catch(() => {
        setSkinState(previous);
        applySkin(previous);
        cache(previous);
        setSaveState("error");
        window.dispatchEvent(new CustomEvent(EVENT, { detail: previous }));
      });
    },
    [skin],
  );

  return { skin, setSkin, mounted, saveState };
}
