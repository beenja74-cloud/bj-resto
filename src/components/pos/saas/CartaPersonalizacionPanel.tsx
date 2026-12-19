import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  DEFAULT_CUSTOM_CONFIG,
  fetchCartaCustomizacion,
  resetCartaCustomizacion,
  saveCartaCustomizacion,
  type CartaCustomConfig,
  type CartaLayout,
  type CartaPreset,
} from "@/lib/carta-customizacion";
import type { CartaDisplayMode } from "@/lib/carta-theme";

const input = "w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm";
const button = "rounded-xl border-2 border-ink px-3 py-2 text-sm font-semibold";

export function CartaPersonalizacionPanel({
  sucursalId,
  sucursal,
  diaPagado,
}: {
  sucursalId: string;
  sucursal: string;
  diaPagado: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [config, setConfig] = useState<CartaCustomConfig>(DEFAULT_CUSTOM_CONFIG);
  const [sections, setSections] = useState("");
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!open || loaded) return;
    setLoading(true);
    void fetchCartaCustomizacion(sucursalId)
      .then((row) => {
        if (row) {
          setEnabled(row.enabled);
          setConfig(row.config);
          setSections(row.config.featured_sections.join("\n"));
        }
        setLoaded(true);
      })
      .catch((error) => toast.error(error instanceof Error ? error.message : "No se pudo cargar"))
      .finally(() => setLoading(false));
  }, [loaded, open, sucursalId]);

  const update = <K extends keyof CartaCustomConfig>(key: K, value: CartaCustomConfig[K]) =>
    setConfig((current) => ({ ...current, [key]: value }));

  const save = async () => {
    setLoading(true);
    try {
      const next = {
        ...config,
        featured_sections: sections
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean)
          .slice(0, 12),
      };
      await saveCartaCustomizacion(sucursalId, enabled, next);
      setConfig(next);
      toast.success(
        diaPagado ? "Personalización guardada" : "Guardada; se activará cuando el día esté pagado",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar");
    } finally {
      setLoading(false);
    }
  };

  const reset = async () => {
    if (!window.confirm(`¿Volver ${sucursal} a la carta predeterminada?`)) return;
    setLoading(true);
    try {
      await resetCartaCustomizacion(sucursalId);
      setEnabled(false);
      toast.success("La carta volverá al modo predeterminado");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo restablecer");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2 rounded-xl border-2 border-ink/20 p-2">
      <button
        type="button"
        className={`${button} min-h-11 transition-colors ${open ? "bg-ink text-canvas" : "bg-card"}`}
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        {open ? "Cerrar" : "Abrir"} personalización avanzada
      </button>
      {open && (
        <div className="space-y-3 border-t-2 border-ink/10 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <strong className="font-display">Carta avanzada · addon por plan</strong>
            <span
              className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${diaPagado ? "bg-lime/50" : "bg-coral/30"}`}
            >
              {diaPagado ? "Día vigente" : "Sin día vigente: usa predeterminada"}
            </span>
          </div>
          <label className="flex min-h-11 items-center gap-3 rounded-xl border-2 border-ink/15 px-3 text-sm font-semibold">
            <input
              type="checkbox"
              checked={enabled}
              disabled={loading}
              aria-label="Activar o desactivar el diseño avanzado de la carta"
              onChange={(event) => setEnabled(event.target.checked)}
              className="size-5 accent-lime"
            />
            <span className="flex-1">Diseño avanzado</span>
            <span
              className={`rounded-lg px-2 py-1 text-xs font-bold ${enabled ? "bg-lime/50" : "bg-ink/10"}`}
            >
              {enabled ? "Activado" : "Desactivado"}
            </span>
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-xs font-semibold">
              Preset
              <select
                className={input}
                value={config.preset}
                onChange={(e) => update("preset", e.target.value as CartaPreset)}
              >
                <option value="editorial">Editorial</option>
                <option value="minimal">Minimal</option>
                <option value="festiva">Festiva</option>
                <option value="neon">Neón</option>
              </select>
            </label>
            <label className="text-xs font-semibold">
              Layout
              <select
                className={input}
                value={config.layout}
                onChange={(e) => update("layout", e.target.value as CartaLayout)}
              >
                <option value="classic">Clásico</option>
                <option value="cards">Tarjetas</option>
                <option value="story">Story / portada</option>
                <option value="compact">Compacto</option>
              </select>
            </label>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              className={input}
              value={config.hero_title}
              onChange={(e) => update("hero_title", e.target.value)}
              placeholder="Título de portada"
              maxLength={120}
            />
            <input
              className={input}
              value={config.hero_subtitle}
              onChange={(e) => update("hero_subtitle", e.target.value)}
              placeholder="Subtítulo / campaña"
              maxLength={240}
            />
          </div>
          <label className="block text-xs font-semibold">
            Secciones destacadas, una por línea
            <textarea
              className={`${input} mt-1 min-h-20`}
              value={sections}
              onChange={(e) => setSections(e.target.value)}
              maxLength={1000}
              placeholder="Favoritos\nNuevos\nPara compartir"
            />
          </label>
          <div className="flex flex-wrap gap-4 text-sm">
            <label>
              <input
                type="checkbox"
                checked={config.show_prices}
                onChange={(e) => update("show_prices", e.target.checked)}
              />{" "}
              <span className="ml-1">Mostrar precios</span>
            </label>
            <label>
              <input
                type="checkbox"
                checked={config.show_allergens}
                onChange={(e) => update("show_allergens", e.target.checked)}
              />{" "}
              <span className="ml-1">Mostrar alérgenos</span>
            </label>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="text-xs font-semibold">
              Vista inicial
              <select
                className={input}
                value={String(config.theme.display_mode ?? "tarjetas")}
                onChange={(e) =>
                  update("theme", {
                    ...config.theme,
                    display_mode: e.target.value as CartaDisplayMode,
                  })
                }
              >
                <option value="tarjetas">Tarjetas</option>
                <option value="fotos">Fotos grandes</option>
                <option value="compacta">Compacta</option>
              </select>
            </label>
            <label className="flex min-h-10 items-center gap-2 rounded-xl border-2 border-ink/15 px-3 text-xs font-semibold">
              <input
                type="checkbox"
                checked={config.theme.show_images !== false}
                onChange={(e) =>
                  update("theme", { ...config.theme, show_images: e.target.checked })
                }
              />
              Mostrar fotos
            </label>
            <label className="flex min-h-10 items-center gap-2 rounded-xl border-2 border-ink/15 px-3 text-xs font-semibold">
              <input
                type="checkbox"
                checked={config.theme.show_descriptions !== false}
                onChange={(e) =>
                  update("theme", { ...config.theme, show_descriptions: e.target.checked })
                }
              />
              Mostrar descripciones
            </label>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="text-xs font-semibold">
              Radio de tarjetas
              <input
                className={input}
                type="number"
                min={0}
                max={32}
                value={config.card_radius}
                onChange={(e) => update("card_radius", Number(e.target.value) || 0)}
              />
            </label>
            <input
              className={input}
              value={String(config.theme.title ?? "")}
              onChange={(e) => update("theme", { ...config.theme, title: e.target.value })}
              placeholder="Título público"
              maxLength={120}
            />
            <input
              className={input}
              value={String(config.theme.brand_hex ?? "")}
              onChange={(e) => update("theme", { ...config.theme, brand_hex: e.target.value })}
              placeholder="Color HEX (#...)"
              maxLength={20}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={`${button} bg-lime`}
              disabled={loading}
              onClick={() => void save()}
            >
              {loading ? "Guardando…" : "Guardar personalización"}
            </button>
            <button
              type="button"
              className={`${button} bg-card`}
              disabled={loading}
              onClick={() => void reset()}
            >
              Volver a predeterminada
            </button>
          </div>
          <p className="text-[11px] text-ink/60">
            La personalización se aísla por sucursal/tenant. Si el día o plan no está vigente, la
            carta pública conserva el tema predeterminado.
          </p>
        </div>
      )}
    </div>
  );
}
