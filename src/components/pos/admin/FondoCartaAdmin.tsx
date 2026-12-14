import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Search, Shuffle, X } from "lucide-react";
import { BusyButton } from "@/components/pos/Loaders";
import {
  BG_MODES,
  DEFAULT_CARTA_THEME,
  fetchCartaTheme,
  pageBackgroundStyle,
  pageOverlayStyle,
  saveCartaTheme,
  type BgMode,
  type CartaTheme,
} from "@/lib/carta-theme";
import { gradientCss, previewCss, randomGradient, searchGradients } from "@/lib/gradients";

const MODO_LABEL: Record<BgMode, string> = {
  liso: "Color de siempre",
  gradiente: "Degradado",
  imagen: "Imagen",
};

/* ================================================================
 * Fondo de la carta pública · degradados buscables e imagen propia
 * ============================================================== */
export function FondoCartaAdmin() {
  const [form, setForm] = useState<CartaTheme>(DEFAULT_CARTA_THEME);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  const [angulo, setAngulo] = useState(135);

  useEffect(() => {
    let vivo = true;
    void fetchCartaTheme().then((t) => {
      if (!vivo) return;
      setForm(t);
      setCargando(false);
    });
    return () => {
      vivo = false;
    };
  }, []);

  const resultados = useMemo(() => searchGradients(busqueda).slice(0, 60), [busqueda]);

  const field =
    "mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm outline-none";
  const label = "text-[11px] font-semibold uppercase tracking-wide text-ink/50";

  function elegir(colors: string[], nombre: string) {
    setForm((f) => ({ ...f, bg_mode: "gradiente", bg_gradient: gradientCss(colors, angulo) }));
    toast.success(`Degradado «${nombre}» aplicado · recuerda guardar`);
  }

  function girar(nuevoAngulo: number) {
    setAngulo(nuevoAngulo);
    setForm((f) => {
      const colores = f.bg_gradient.match(/#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)/g);
      if (!colores || colores.length < 2) return f;
      return { ...f, bg_gradient: gradientCss(colores, nuevoAngulo) };
    });
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await saveCartaTheme(form);
    if (error) toast.error(error);
    else toast.success("Fondo de la carta guardado 🎨");
  }

  const fondo = pageBackgroundStyle(form);
  const velo = pageOverlayStyle(form);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <form onSubmit={guardar} className="space-y-4 rounded-2xl border-2 border-ink bg-card p-4">
        <div>
          <h2 className="font-display text-lg font-semibold">Fondo de la carta</h2>
          <p className="text-[11px] text-ink/50">
            Ponle un degradado o una imagen de fondo a la carta que ven los clientes.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {BG_MODES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setForm({ ...form, bg_mode: m })}
              className={`rounded-xl border-2 border-ink px-3 py-1.5 text-xs font-semibold ${
                form.bg_mode === m ? "bg-ink text-card" : "bg-canvas hover:bg-butter/50"
              }`}
            >
              {MODO_LABEL[m]}
            </button>
          ))}
        </div>

        {form.bg_mode === "gradiente" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink/40" />
                <input
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar: azul, cálido, postre, noche…"
                  className="w-full rounded-xl border-2 border-ink bg-canvas py-2 pl-8 pr-8 text-sm outline-none"
                />
                {busqueda && (
                  <button
                    type="button"
                    aria-label="Limpiar búsqueda"
                    onClick={() => setBusqueda("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-ink/50"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </span>
              <button
                type="button"
                onClick={() => {
                  const g = randomGradient();
                  elegir(g.colors, g.name);
                }}
                className="inline-flex items-center gap-1 rounded-xl border-2 border-ink bg-butter px-3 py-2 text-xs font-semibold"
              >
                <Shuffle className="size-3.5" /> Sorpréndeme
              </button>
            </div>

            <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
              {resultados.map((g) => (
                <button
                  key={g.name}
                  type="button"
                  onClick={() => elegir(g.colors, g.name)}
                  className="overflow-hidden rounded-xl border-2 border-ink text-left transition hover:-translate-y-px"
                >
                  <span className="block h-12 w-full" style={{ backgroundImage: previewCss(g) }} />
                  <span className="block bg-canvas px-2 py-1 text-[11px] font-semibold">
                    {g.name}
                  </span>
                </button>
              ))}
              {resultados.length === 0 && (
                <p className="col-span-full text-[12px] text-ink/50">
                  Sin resultados. Prueba con «verde», «noche» o «dulce».
                </p>
              )}
            </div>

            <label className="block">
              <span className={label}>Inclinación del degradado · {angulo}°</span>
              <input
                type="range"
                min={0}
                max={360}
                step={5}
                value={angulo}
                onChange={(e) => girar(Number(e.target.value))}
                className="mt-2 w-full accent-ink"
              />
            </label>

            <label className="block">
              <span className={label}>Degradado propio (CSS)</span>
              <input
                value={form.bg_gradient}
                onChange={(e) => setForm({ ...form, bg_gradient: e.target.value })}
                className={`${field} font-mono text-[11px]`}
                placeholder="linear-gradient(135deg, #ffd166, #ff9a9e)"
              />
              <span className="mt-1 block text-[11px] text-ink/50">
                Puedes pegar aquí el código de cualquier degradado que encuentres en la web.
              </span>
            </label>
          </div>
        )}

        {form.bg_mode === "imagen" && (
          <label className="block">
            <span className={label}>Imagen de fondo (URL)</span>
            <input
              value={form.bg_image_url}
              onChange={(e) => setForm({ ...form, bg_image_url: e.target.value })}
              className={field}
              placeholder="https://…/fondo.jpg"
            />
          </label>
        )}

        {form.bg_mode !== "liso" && (
          <label className="block">
            <span className={label}>Velo blanco para que se lea · {form.bg_overlay}%</span>
            <input
              type="range"
              min={0}
              max={90}
              step={5}
              value={form.bg_overlay}
              onChange={(e) => setForm({ ...form, bg_overlay: Number(e.target.value) })}
              className="mt-2 w-full accent-ink"
            />
          </label>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <BusyButton
            type="submit"
            busyLabel="Guardando…"
            disabled={cargando}
            className="rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-semibold text-lime-foreground"
          >
            Guardar fondo
          </BusyButton>
          <BusyButton
            busyLabel="…"
            onClick={() =>
              setForm({
                ...form,
                bg_mode: "liso",
                bg_gradient: "",
                bg_image_url: "",
                bg_overlay: 0,
              })
            }
            className="rounded-xl border-2 border-ink bg-card px-4 py-2 text-sm font-semibold"
          >
            Quitar fondo
          </BusyButton>
        </div>
      </form>

      <div className="rounded-2xl border-2 border-ink bg-canvas p-4">
        <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
          Vista previa del fondo
        </p>
        <div
          style={fondo ?? undefined}
          className={`relative overflow-hidden rounded-xl border-2 border-ink p-3 ${fondo ? "" : "bg-canvas"}`}
        >
          {velo && <div aria-hidden className="absolute inset-0" style={velo} />}
          <div className="relative space-y-2">
            <div className="rounded-xl border-2 border-ink bg-card px-3 py-2">
              <p className="font-display text-sm font-bold">{form.title || "Nuestra carta"}</p>
              <p className="text-[11px] text-ink/55">{form.tagline || "Cocina casera"}</p>
            </div>
            <div className="rounded-xl border-2 border-ink bg-card px-3 py-2 text-[11px]">
              Plato de ejemplo · $6.990
            </div>
            <div className="rounded-xl border-2 border-ink bg-card px-3 py-2 text-[11px]">
              Otro plato · $8.500
            </div>
          </div>
        </div>
        <p className="mt-3 text-[11px] text-ink/50">
          Si el fondo no se guarda, revisa las migraciones canónicas pendientes en{" "}
          <span className="font-mono">supabase/migrations/</span>.
        </p>
      </div>
    </div>
  );
}
