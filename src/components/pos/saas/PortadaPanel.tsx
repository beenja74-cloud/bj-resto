import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Eye, EyeOff, Image as ImageIcon, Save, Store } from "lucide-react";
import {
  PORTADA_POR_DEFECTO,
  fetchPortada,
  fetchSucursalesPublicas,
  guardarPortada,
  guardarPortadaLocal,
  type PortadaCarta,
  type SucursalPublica,
} from "@/lib/saas";

const card = "rounded-2xl border-2 border-ink bg-card p-4";
const input = "w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm";
const btn = "rounded-xl border-2 border-ink bg-butter px-3 py-2 text-sm font-semibold";
const btnSoft = "rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold";
const chip = "grid size-8 place-items-center rounded-lg border-2 border-ink bg-canvas";

/**
 * Portada de la carta pública (/carta): el equipo dueño del software elige el
 * fondo, los textos, si hay buscador y qué locales aparecen y en qué orden.
 */
export function PortadaPanel() {
  const [ajustes, setAjustes] = useState<PortadaCarta>(PORTADA_POR_DEFECTO);
  const [locales, setLocales] = useState<SucursalPublica[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [cambiandoVisibilidad, setCambiandoVisibilidad] = useState<string | null>(null);

  const cargar = async () => {
    setCargando(true);
    try {
      const [p, l] = await Promise.all([fetchPortada(), fetchSucursalesPublicas()]);
      setAjustes(p);
      setLocales(
        [...l].sort(
          (a, b) =>
            a.portada_orden - b.portada_orden ||
            `${a.restaurante} ${a.nombre}`.localeCompare(`${b.restaurante} ${b.nombre}`),
        ),
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargar();
  }, []);

  const guardarAjustes = async () => {
    setGuardando(true);
    try {
      await guardarPortada(ajustes);
      toast.success("Portada guardada");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
    } finally {
      setGuardando(false);
    }
  };

  const alternarVisible = async (l: SucursalPublica) => {
    if (cambiandoVisibilidad) return;
    const valor = !l.portada_visible;
    setCambiandoVisibilidad(l.slug);
    setLocales((prev) =>
      prev.map((x) => (x.slug === l.slug ? { ...x, portada_visible: valor } : x)),
    );
    try {
      await guardarPortadaLocal(l.slug, { portada_visible: valor });
      toast.success(valor ? "Local visible en la portada" : "Local oculto de la portada");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
      void cargar();
    } finally {
      setCambiandoVisibilidad(null);
    }
  };

  const mover = async (indice: number, hacia: -1 | 1) => {
    const destino = indice + hacia;
    if (destino < 0 || destino >= locales.length) return;
    const nuevo = [...locales];
    const a = nuevo[indice]!;
    const b = nuevo[destino]!;
    nuevo[indice] = b;
    nuevo[destino] = a;
    const conOrden = nuevo.map((x, i) => ({ ...x, portada_orden: i + 1 }));
    setLocales(conOrden);
    try {
      await Promise.all(
        [conOrden[indice]!, conOrden[destino]!].map((x) =>
          guardarPortadaLocal(x.slug, { portada_orden: x.portada_orden }),
        ),
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar el orden");
      void cargar();
    }
  };

  if (cargando) return <p className="text-sm text-ink/60">Cargando la portada…</p>;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-4">
        <section className={`${card} space-y-3`}>
          <p className="flex items-center gap-2 font-display font-semibold">
            <ImageIcon className="size-4" aria-hidden /> Fondo y textos
          </p>

          <div className="grid gap-2 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold">
              Título
              <input
                className={input}
                value={ajustes.titulo}
                onChange={(e) => setAjustes({ ...ajustes, titulo: e.target.value })}
              />
            </label>
            <label className="space-y-1 text-xs font-semibold">
              Bajada
              <input
                className={input}
                value={ajustes.bajada}
                onChange={(e) => setAjustes({ ...ajustes, bajada: e.target.value })}
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs font-semibold">
            Imagen de fondo (dirección web)
            <input
              className={input}
              placeholder="https://…/fondo.jpg"
              value={ajustes.fondo_url ?? ""}
              onChange={(e) => setAjustes({ ...ajustes, fondo_url: e.target.value || null })}
            />
          </label>

          <div className="grid gap-2 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold">
              Color de fondo
              <span className="flex items-center gap-2">
                <input
                  type="color"
                  className="size-10 rounded-lg border-2 border-ink bg-canvas"
                  value={ajustes.fondo_color ?? "#fcfbf8"}
                  onChange={(e) => setAjustes({ ...ajustes, fondo_color: e.target.value })}
                />
                <button
                  className={btnSoft}
                  onClick={() => setAjustes({ ...ajustes, fondo_color: null })}
                >
                  Sin color
                </button>
              </span>
            </label>
            <label className="space-y-1 text-xs font-semibold">
              Velo oscuro sobre el fondo ({Math.round(ajustes.velo * 100)}%)
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                className="w-full"
                value={Math.round(ajustes.velo * 100)}
                onChange={(e) => setAjustes({ ...ajustes, velo: Number(e.target.value) / 100 })}
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={ajustes.mostrar_buscador}
                onChange={(e) => setAjustes({ ...ajustes, mostrar_buscador: e.target.checked })}
              />
              Mostrar buscador
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={ajustes.agrupar_cadenas}
                onChange={(e) => setAjustes({ ...ajustes, agrupar_cadenas: e.target.checked })}
              />
              Agrupar locales de una misma cadena
            </label>
          </div>

          <button className={btn} disabled={guardando} onClick={() => void guardarAjustes()}>
            <Save className="mr-1 inline size-4" /> {guardando ? "Guardando…" : "Guardar portada"}
          </button>
        </section>

        <section className={`${card} space-y-2`}>
          <p className="flex items-center gap-2 font-display font-semibold">
            <Store className="size-4" aria-hidden /> Locales que aparecen y su orden
          </p>
          <p className="text-xs text-ink/60">
            El ojo tachado esconde el local de la portada (su carta sigue funcionando por su propia
            dirección). Las flechas cambian el orden en que se ven.
          </p>

          <ul className="space-y-2">
            {locales.map((l, i) => (
              <li
                key={l.slug}
                className={`flex items-center gap-2 rounded-xl border-2 border-ink px-2 py-2 ${
                  l.portada_visible ? "bg-canvas" : "bg-ink/5 opacity-60"
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{l.restaurante}</span>
                  <span className="block truncate text-[11px] text-ink/60">
                    {[l.nombre, l.comuna].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <button
                  className={chip}
                  aria-label="Subir"
                  disabled={i === 0}
                  onClick={() => void mover(i, -1)}
                >
                  <ArrowUp className="size-4" />
                </button>
                <button
                  className={chip}
                  aria-label="Bajar"
                  disabled={i === locales.length - 1}
                  onClick={() => void mover(i, 1)}
                >
                  <ArrowDown className="size-4" />
                </button>
                <button
                  className={`${chip} min-h-11 min-w-11 gap-1 px-2 transition-colors ${l.portada_visible ? "bg-lime/50" : "bg-ink text-canvas"}`}
                  aria-pressed={l.portada_visible}
                  aria-label={
                    l.portada_visible ? "Esconder de la portada" : "Mostrar en la portada"
                  }
                  title={
                    l.portada_visible
                      ? "Visible en portada · ocultar"
                      : "Oculto · mostrar en portada"
                  }
                  disabled={cambiandoVisibilidad !== null}
                  onClick={() => void alternarVisible(l)}
                >
                  {l.portada_visible ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                  <span className="text-[10px] font-semibold">
                    {l.portada_visible ? "Visible" : "Oculto"}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {locales.length === 0 && (
            <p className="text-sm text-ink/60">Todavía no hay locales creados.</p>
          )}
        </section>
      </div>

      {/* Vista previa: así se verá la pantalla donde el cliente elige local. */}
      <section className={`${card} space-y-2 lg:sticky lg:top-16 lg:h-fit`}>
        <p className="font-display font-semibold">Vista previa</p>
        <div
          className="relative overflow-hidden rounded-2xl border-2 border-ink p-4"
          style={{
            backgroundColor: ajustes.fondo_color ?? "var(--color-canvas)",
            backgroundImage: ajustes.fondo_url ? `url(${ajustes.fondo_url})` : undefined,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <div
            className="pointer-events-none absolute inset-0 bg-black"
            style={{ opacity: ajustes.velo }}
            aria-hidden
          />
          <div className="relative space-y-3 text-center">
            <p className="font-display text-lg font-bold">{ajustes.titulo}</p>
            <p className="text-xs opacity-70">{ajustes.bajada}</p>
            {ajustes.mostrar_buscador && (
              <div className="rounded-xl border-2 border-ink bg-card px-3 py-1.5 text-left text-xs text-ink/40">
                Buscar restaurante
              </div>
            )}
            {locales
              .filter((l) => l.portada_visible && l.activa)
              .slice(0, 4)
              .map((l) => (
                <div
                  key={l.slug}
                  className="rounded-xl border-2 border-ink bg-card px-3 py-2 text-left text-xs font-semibold"
                >
                  {l.restaurante}
                </div>
              ))}
          </div>
        </div>
      </section>
    </div>
  );
}
