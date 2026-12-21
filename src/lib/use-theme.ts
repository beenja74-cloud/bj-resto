import { useCallback, useEffect, useState } from "react";
import { useStartupStyle } from "@/lib/startup-style-context";

const STORAGE_KEY = "orderly-theme";
const EVENT = "orderly-theme-change";
export type Theme = "light" | "dark";

function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "light";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === "dark" || stored === "light") return stored;
  // Predeterminado: modo claro (no seguir el tema oscuro del sistema).
  return "light";
}

function persist(next: Theme) {
  document.documentElement.classList.toggle("dark", next === "dark");
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
  // Queda guardado para todo el servicio (la base sólo acepta al equipo dueño).
  void import("@/lib/saas-estilo").then(({ guardarEstiloGlobal }) =>
    guardarEstiloGlobal({ modo: next }),
  );
}

export function useTheme() {
  const startup = useStartupStyle();
  const [theme, setTheme] = useState<Theme>(startup?.modo ?? "light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const initial = startup?.modo ?? getInitialTheme();
    setTheme(initial);
    document.documentElement.classList.toggle("dark", initial === "dark");

    // El estilo guardado por el equipo dueño puede llegar después de abrir.
    const onChange = (e: Event) => {
      const next = (e as CustomEvent).detail;
      if (next === "light" || next === "dark") setTheme(next);
    };
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, [startup]);

  const toggle = useCallback(() => {
    setTheme((prev) => {
      const next: Theme = prev === "light" ? "dark" : "light";
      persist(next);
      return next;
    });
  }, []);

  const set = useCallback((next: Theme) => {
    setTheme(next);
    persist(next);
  }, []);

  return { theme, toggle, set, mounted };
}
