import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronRight, Search, X } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/pos/AppShell";
import { BusyButton } from "@/components/pos/Loaders";
import { formatCLP, type MenuItem, type MenuVariant, type Station } from "@/lib/pos-data";
import { BADGES } from "@/lib/carta-theme";
import { STOCK_PHOTOS } from "@/lib/stock-photos";
import { useCarta } from "@/modules/carta/store";

export const Route = createFileRoute("/menu")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
      { title: "Administración de menú · BJresto" },
      {
        name: "description",
        content:
          "Edita precios, disponibilidad y estación de despacho de cada producto de la carta.",
      },
      { property: "og:title", content: "Administración de menú · BJresto" },
      {
        property: "og:description",
        content: "Carta por categorías con precios y disponibilidad editables en el turno.",
      },
    ],
  }),
  component: MenuPage,
});

const stations: Station[] = ["cocina", "barra"];

function MenuPage() {
  const {
    menu,
    categories,
    toggleAvailability,
    updateMenuPrice,
    createCategory,
    deleteCategory,
    createMenuItem,
    updateMenuItem,
    deleteMenuItem,
  } = useCarta();

  const [catName, setCatName] = useState("");
  const [name, setName] = useState("");
  const [price, setPrice] = useState(0);
  const [categoryId, setCategoryId] = useState("");
  const [station, setStation] = useState<Station>("cocina");

  // Filtros del listado: la carta larga era un scroll interminable.
  const [busqueda, setBusqueda] = useState("");
  const [filtroCat, setFiltroCat] = useState("");
  const [filtroDisp, setFiltroDisp] = useState<"todos" | "disponibles" | "agotados">("todos");
  const [abiertas, setAbiertas] = useState<Record<string, boolean>>({});
  const [nuevoAbierto, setNuevoAbierto] = useState(false);

  async function run(fn: () => Promise<void>, ok: string) {
    try {
      await fn();
      toast.success(ok);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error");
    }
  }

  const q = busqueda.trim().toLowerCase();
  const filtrados = menu.filter(
    (m) =>
      (!q ||
        m.name.toLowerCase().includes(q) ||
        (m.description ?? "").toLowerCase().includes(q) ||
        (m.details ?? "").toLowerCase().includes(q)) &&
      (filtroDisp === "todos" || (filtroDisp === "disponibles" ? m.available : !m.available)) &&
      (!filtroCat || (m.categoryId || "") === filtroCat),
  );

  const grupos = [
    ...categories.map((c) => ({ id: c.id, name: c.name })),
    ...(menu.some((m) => !m.categoryId) ? [{ id: "", name: "Sin categoría" }] : []),
  ]
    .filter((g) => !filtroCat || g.id === filtroCat)
    .map((g) => ({ ...g, items: filtrados.filter((m) => (m.categoryId || "") === g.id) }))
    .filter((g) => g.items.length > 0 || (!q && !filtroCat && filtroDisp === "todos"));

  const filtrando = q.length > 0 || !!filtroCat || filtroDisp !== "todos";
  // Con filtros activos se abre todo; si no, sólo lo que el usuario despliegue.
  const estaAbierta = (id: string) => filtrando || abiertas[id || "none"] === true;
  const totalVisible = grupos.reduce((n, g) => n + g.items.length, 0);

  return (
    <AppShell view="menu" title="Administración de menú">
      <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-8">
        <div className="mb-5">
          <h2 className="text-balance font-display text-2xl font-semibold">Carta del local</h2>
          <p className="text-pretty text-sm text-ink/60">
            Ajusta precio y disponibilidad; los cambios afectan la toma de pedido al instante.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setNuevoAbierto((v) => !v)}
          aria-expanded={nuevoAbierto}
          className="mb-3 flex items-center gap-2 rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold"
        >
          <ChevronRight
            className={`size-4 transition-transform ${nuevoAbierto ? "rotate-90" : ""}`}
          />
          Agregar categoría o producto
        </button>

        <div
          className={`pop mb-8 gap-4 rounded-2xl border-2 border-ink bg-card p-4 md:grid-cols-2 ${
            nuevoAbierto ? "grid" : "hidden"
          }`}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!catName.trim()) return;
              void run(() => createCategory(catName.trim()), "Categoría creada").then(() =>
                setCatName(""),
              );
            }}
            className="space-y-2"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
              Nueva categoría
            </p>
            <div className="flex gap-2">
              <input
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Postres"
                className="min-w-0 flex-1 rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
              />
              <BusyButton
                type="submit"
                busyLabel="Creando…"
                className="pop rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-semibold text-lime-foreground"
              >
                Crear
              </BusyButton>
            </div>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              void run(
                () => createMenuItem({ name: name.trim(), categoryId, price, station }),
                "Producto creado",
              ).then(() => {
                setName("");
                setPrice(0);
              });
            }}
            className="space-y-2"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
              Nuevo producto
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Pastel de choclo"
                className="min-w-0 flex-1 rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={0}
                step={100}
                value={price}
                onChange={(e) => setPrice(Number(e.target.value) || 0)}
                className="w-28 rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
              />
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
              >
                <option value="">Sin categoría</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={station}
                onChange={(e) => setStation(e.target.value as Station)}
                className="rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm capitalize"
              >
                {stations.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <BusyButton
                type="submit"
                busyLabel="Creando…"
                className="pop rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-semibold text-lime-foreground"
              >
                Crear
              </BusyButton>
            </div>
          </form>
        </div>

        {/* Buscador y filtros: evita el scroll infinito con cartas largas. */}
        <div className="sticky top-0 z-10 -mx-3 mb-5 border-b-2 border-ink bg-canvas/95 px-3 py-3 backdrop-blur sm:-mx-8 sm:px-8">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1 basis-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink/40" />
              <input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar plato por nombre o descripción…"
                aria-label="Buscar producto"
                className="w-full rounded-xl border-2 border-ink bg-card py-2 pl-8 pr-8 text-sm"
              />
              {busqueda && (
                <button
                  onClick={() => setBusqueda("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-ink/50"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
            <select
              value={filtroCat}
              onChange={(e) => setFiltroCat(e.target.value)}
              aria-label="Filtrar por categoría"
              className="rounded-xl border-2 border-ink bg-card px-2.5 py-2 text-sm"
            >
              <option value="">Todas las categorías</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              {menu.some((m) => !m.categoryId) && <option value="">Sin categoría</option>}
            </select>
            <select
              value={filtroDisp}
              onChange={(e) => setFiltroDisp(e.target.value as typeof filtroDisp)}
              aria-label="Filtrar por disponibilidad"
              className="rounded-xl border-2 border-ink bg-card px-2.5 py-2 text-sm"
            >
              <option value="todos">Disponibles y agotados</option>
              <option value="disponibles">Sólo disponibles</option>
              <option value="agotados">Sólo agotados</option>
            </select>
            <div className="flex gap-1.5">
              <button
                onClick={() =>
                  setAbiertas(Object.fromEntries(grupos.map((g) => [g.id || "none", true])))
                }
                className="rounded-xl border-2 border-ink bg-card px-2.5 py-2 text-[11px] font-semibold"
              >
                Abrir todo
              </button>
              <button
                onClick={() => setAbiertas({})}
                className="rounded-xl border-2 border-ink bg-card px-2.5 py-2 text-[11px] font-semibold"
              >
                Cerrar todo
              </button>
              {filtrando && (
                <button
                  onClick={() => {
                    setBusqueda("");
                    setFiltroCat("");
                    setFiltroDisp("todos");
                  }}
                  className="rounded-xl border-2 border-ink bg-butter px-2.5 py-2 text-[11px] font-semibold"
                >
                  Quitar filtros
                </button>
              )}
            </div>
          </div>
          <p className="mt-1.5 text-[11px] text-ink/50">
            {totalVisible} producto{totalVisible === 1 ? "" : "s"}
            {filtrando ? " que coinciden con el filtro" : " en la carta"}
          </p>
        </div>

        <div className="space-y-4">
          {grupos.length === 0 && (
            <p className="rounded-xl border-2 border-dashed border-ink/40 p-8 text-center text-sm text-ink/55">
              No hay productos que coincidan con la búsqueda.
            </p>
          )}
          {grupos.map((cat) => (
            <div key={cat.id || "none"} className="rounded-2xl border-2 border-ink bg-card/50">
              <div className="flex items-center gap-2 p-3">
                <button
                  type="button"
                  onClick={() =>
                    setAbiertas((a) => ({ ...a, [cat.id || "none"]: !estaAbierta(cat.id) }))
                  }
                  aria-expanded={estaAbierta(cat.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <ChevronRight
                    className={`size-4 shrink-0 transition-transform ${
                      estaAbierta(cat.id) ? "rotate-90" : ""
                    }`}
                  />
                  <span className="truncate font-display text-sm font-semibold">{cat.name}</span>
                  <span className="shrink-0 rounded-full border-2 border-ink bg-canvas px-2 py-0.5 text-[10px] font-bold">
                    {cat.items.length}
                  </span>
                </button>
                {cat.id && (
                  <BusyButton
                    busyLabel="…"
                    onClick={() => run(() => deleteCategory(cat.id), "Categoría eliminada")}
                    className="shrink-0 rounded-lg border-2 border-ink bg-card px-2 py-1 text-[10px] font-semibold"
                  >
                    Eliminar
                  </BusyButton>
                )}
              </div>
              {estaAbierta(cat.id) && (
                <div className="grid grid-cols-1 gap-3 p-3 pt-0 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
                  {cat.items.map((item) => (
                    <div key={item.id} className="pop rounded-2xl border-2 border-ink bg-card p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <input
                            value={item.name}
                            onChange={(e) => void updateMenuItem(item.id, { name: e.target.value })}
                            className="w-full rounded-lg border-2 border-transparent bg-transparent font-display text-base font-semibold hover:border-ink/20 focus:border-ink focus:outline-none"
                          />
                          <p className="text-[11px] uppercase tracking-[0.14em] text-ink/50">
                            {item.station} · {item.modifiers.length} modificadores
                          </p>
                        </div>
                        <BusyButton
                          busyLabel="…"
                          onClick={() => toggleAvailability(item.id)}
                          className={`rounded-full border-2 border-ink px-2.5 py-1 text-xs font-bold ${
                            item.available
                              ? "bg-lime text-lime-foreground"
                              : "bg-coral text-coral-foreground"
                          }`}
                        >
                          {item.available ? "Disponible" : "Agotado"}
                        </BusyButton>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        <select
                          value={item.categoryId}
                          onChange={(e) =>
                            void updateMenuItem(item.id, { categoryId: e.target.value })
                          }
                          className="min-w-0 flex-1 rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-xs"
                        >
                          <option value="">Sin categoría</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={item.station}
                          onChange={(e) =>
                            void updateMenuItem(item.id, { station: e.target.value as Station })
                          }
                          className="rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-xs capitalize"
                        >
                          {stations.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="mt-3 space-y-2">
                        <div className="flex gap-2">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="size-16 shrink-0 rounded-lg border-2 border-ink object-cover"
                            />
                          ) : (
                            <div className="grid size-16 shrink-0 place-items-center rounded-lg border-2 border-dashed border-ink/40 text-[9px] uppercase text-ink/40">
                              Sin foto
                            </div>
                          )}
                          <input
                            value={item.imageUrl ?? ""}
                            onChange={(e) =>
                              void updateMenuItem(item.id, { imageUrl: e.target.value })
                            }
                            placeholder="Pega el link de la foto…"
                            className="min-w-0 flex-1 rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-xs"
                          />
                        </div>
                        <input
                          value={item.description ?? ""}
                          onChange={(e) =>
                            void updateMenuItem(item.id, { description: e.target.value })
                          }
                          placeholder="Descripción para la carta pública"
                          className="w-full rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-xs"
                        />
                        <VariantEditor item={item} onSave={updateMenuItem} />

                        <div className="flex flex-wrap gap-1.5">
                          {STOCK_PHOTOS.slice(0, 8).map((p) => (
                            <BusyButton
                              key={p.url}
                              busyLabel="…"
                              title={p.label}
                              onClick={() => updateMenuItem(item.id, { imageUrl: p.url })}
                              className="size-8 overflow-hidden rounded-md border-2 border-ink"
                            >
                              <img src={p.url} alt={p.label} className="size-full object-cover" />
                            </BusyButton>
                          ))}
                          {item.imageUrl && (
                            <BusyButton
                              busyLabel="…"
                              onClick={() => updateMenuItem(item.id, { imageUrl: "" })}
                              className="rounded-md border-2 border-ink bg-card px-2 text-[10px] font-semibold"
                            >
                              Quitar foto
                            </BusyButton>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex items-center gap-2">
                        <span className="font-display text-lg font-bold">
                          {formatCLP(item.price)}
                        </span>
                        <BusyButton
                          busyLabel="…"
                          onClick={() => updateMenuPrice(item.id, Math.max(0, item.price - 500))}
                          className="ml-auto size-7 rounded-lg border-2 border-ink bg-canvas text-sm font-bold"
                        >
                          −
                        </BusyButton>
                        <BusyButton
                          busyLabel="…"
                          onClick={() => updateMenuPrice(item.id, item.price + 500)}
                          className="size-7 rounded-lg border-2 border-ink bg-canvas text-sm font-bold"
                        >
                          +
                        </BusyButton>
                        <BusyButton
                          busyLabel="…"
                          onClick={() => run(() => deleteMenuItem(item.id), "Producto eliminado")}
                          className="rounded-lg border-2 border-ink bg-coral px-2 py-1 text-[11px] font-semibold text-coral-foreground"
                        >
                          Borrar
                        </BusyButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}

/**
 * Detalle y variaciones del plato (media porción, tamaño grande, agregados).
 * Se guardan al salir del campo para no disparar una escritura por tecla.
 */
function VariantEditor({
  item,
  onSave,
}: {
  item: MenuItem;
  onSave: (id: string, patch: Partial<MenuItem>) => Promise<void>;
}) {
  const [details, setDetails] = useState(item.details ?? "");
  const [abierto, setAbierto] = useState(false);
  const variants = item.variants ?? [];

  function guardarVariantes(next: MenuVariant[]) {
    void onSave(item.id, { variants: next }).catch((e) =>
      toast.error(e instanceof Error ? e.message : "No se pudo guardar la variación"),
    );
  }

  return (
    <div className="rounded-lg border-2 border-dashed border-ink/30 p-2">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className="flex w-full items-center justify-between text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/50"
      >
        <span>
          Detalle, sello y variaciones{variants.length > 0 ? ` · ${variants.length}` : ""}
        </span>
        <span>{abierto ? "−" : "+"}</span>
      </button>

      {abierto && (
        <div className="mt-2 space-y-2">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/50">
              Sello en la carta
            </span>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => void onSave(item.id, { badge: null })}
                className={`rounded-lg border-2 border-ink px-2 py-1 text-[11px] font-semibold ${
                  item.badge ? "bg-canvas" : "bg-ink text-canvas"
                }`}
              >
                Sin sello
              </button>
              {BADGES.map((b) => (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => void onSave(item.id, { badge: b.key })}
                  className={`rounded-lg border-2 border-ink px-2 py-1 text-[11px] font-semibold ${
                    item.badge === b.key ? "bg-ink text-canvas" : "bg-canvas"
                  }`}
                >
                  <span aria-hidden>{b.icon}</span> {b.label}
                </button>
              ))}
            </div>
          </div>

          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            onBlur={() => {
              if ((item.details ?? "") !== details) void onSave(item.id, { details });
            }}
            rows={3}
            placeholder="Detalle largo: ingredientes, preparación, alérgenos…"
            className="w-full rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-xs"
          />

          {variants.map((v, i) => (
            <div key={v.id} className="flex flex-wrap gap-1.5">
              <input
                value={v.name}
                onChange={(e) =>
                  guardarVariantes(
                    variants.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
                  )
                }
                placeholder="Media porción"
                className="min-w-0 flex-1 rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-xs"
              />
              <input
                type="number"
                min={0}
                step={100}
                value={v.price}
                onChange={(e) =>
                  guardarVariantes(
                    variants.map((x, j) =>
                      j === i ? { ...x, price: Number(e.target.value) || 0 } : x,
                    ),
                  )
                }
                className="w-24 rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-xs"
              />
              <input
                value={v.note ?? ""}
                onChange={(e) =>
                  guardarVariantes(
                    variants.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)),
                  )
                }
                placeholder="Nota (para compartir…)"
                className="min-w-0 flex-1 rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-xs"
              />
              <button
                type="button"
                onClick={() => guardarVariantes(variants.filter((_, j) => j !== i))}
                className="rounded-lg border-2 border-ink bg-coral px-2 text-[11px] font-semibold text-coral-foreground"
              >
                Quitar
              </button>
            </div>
          ))}

          <button
            type="button"
            onClick={() =>
              guardarVariantes([
                ...variants,
                {
                  id:
                    typeof crypto !== "undefined" && "randomUUID" in crypto
                      ? crypto.randomUUID()
                      : `v-${Date.now()}`,
                  name: "",
                  price: item.price,
                  note: "",
                },
              ])
            }
            className="rounded-lg border-2 border-ink bg-butter px-2 py-1 text-[11px] font-semibold"
          >
            Agregar variación
          </button>
        </div>
      )}
    </div>
  );
}
