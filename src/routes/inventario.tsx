import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/pos/AppShell";
import { BusyButton } from "@/components/pos/Loaders";
import { InventorySuppliersPanel } from "@/components/pos/inventory/InventorySuppliersPanel";
import { inventoryMode } from "@/lib/access";
import { useAuth } from "@/lib/auth-context";
import { normalizeInventoryImageUrl } from "@/lib/inventory-image";
import type { InventoryItem } from "@/lib/pos-data";
import { useCarta } from "@/modules/carta/store";
import { useInventario } from "@/modules/inventario/store";

export const Route = createFileRoute("/inventario")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
      { title: "Inventario · BJresto" },
      {
        name: "description",
        content:
          "Control de insumos por área con alertas de stock crítico y ajustes rápidos del turno.",
      },
      { property: "og:title", content: "Inventario · BJresto" },
      {
        property: "og:description",
        content: "Niveles críticos marcados para actuar antes del servicio.",
      },
    ],
  }),
  component: InventarioPage,
});

function statusOf(item: InventoryItem) {
  if (item.stock <= item.min / 2)
    return { label: "Crítico", cls: "bg-coral text-coral-foreground" };
  if (item.stock < item.min) return { label: "Bajo", cls: "bg-butter" };
  return { label: "OK", cls: "bg-lime text-lime-foreground" };
}

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
}

function InventarioPage() {
  const { session } = useAuth();
  const readOnly = inventoryMode(session) === "view";
  // Frontera de motores: insumos/recetas/movimientos vienen de inventario;
  // el menú para el selector de recetas viene de carta (useCarta). Ninguno
  // de los dos hooks expone la superficie del otro.
  const {
    inventory,
    recipes,
    movements,
    adjustStock,
    createInventoryItem,
    updateInventoryItem,
    deleteInventoryItem,
    setRecipe,
  } = useInventario();
  const menu = useCarta((s) => s.menu);
  const alerts = inventory.filter((i) => i.stock < i.min).length;

  const [form, setForm] = useState({
    name: "",
    area: "cocina",
    unit: "kg",
    stock: 0,
    min: 0,
    par: 0,
    imageUrl: "",
  });
  const [recipeItemId, setRecipeItemId] = useState<string>("");
  const [search, setSearch] = useState("");
  const [areaFilter, setAreaFilter] = useState("todas");
  const [imageDrafts, setImageDrafts] = useState<Record<string, string>>({});

  const itemName = useMemo(
    () => Object.fromEntries(inventory.map((i) => [i.id, i])) as Record<string, InventoryItem>,
    [inventory],
  );
  const recipeRows = recipes.filter((r) => r.itemId === recipeItemId);
  const areas = useMemo(
    () => Array.from(new Set(inventory.map((item) => item.area.trim()).filter(Boolean))).sort(),
    [inventory],
  );
  const visibleInventory = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return inventory.filter((item) => {
      const matchesSearch =
        !needle || `${item.name} ${item.area}`.toLocaleLowerCase().includes(needle);
      return matchesSearch && (areaFilter === "todas" || item.area === areaFilter);
    });
  }, [areaFilter, inventory, search]);
  const critical = inventory.filter((item) => item.stock <= item.min / 2).length;

  async function run(fn: () => Promise<void>, ok: string) {
    try {
      await fn();
      toast.success(ok);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error");
    }
  }

  return (
    <AppShell view="inventario" title="Inventario">
      <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-balance font-display text-2xl font-semibold">
              Inventario · Alertas de stock
            </h2>
            <p className="text-pretty text-sm text-ink/60">
              {readOnly
                ? "Vista de cocina: puedes consultar el stock, no modificarlo."
                : "Niveles críticos marcados en coral para el turno."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {readOnly && (
              <span className="rounded-lg border-2 border-ink bg-butter px-3 py-1.5 text-sm font-semibold">
                Solo lectura
              </span>
            )}
            <span className="rounded-lg border-2 border-ink bg-coral/25 px-3 py-1.5 text-sm font-semibold">
              {alerts} alertas
            </span>
          </div>
        </div>

        {!readOnly && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!form.name.trim()) return;
              const imageUrl = normalizeInventoryImageUrl(form.imageUrl);
              if (form.imageUrl.trim() && !imageUrl) {
                toast.error("La imagen debe ser un enlace https:// o una ruta /manus-storage/.");
                return;
              }
              void run(
                () => createInventoryItem({ ...form, imageUrl, name: form.name.trim() }),
                "Insumo creado",
              ).then(() =>
                setForm({
                  name: "",
                  area: form.area,
                  unit: form.unit,
                  stock: 0,
                  min: 0,
                  par: 0,
                  imageUrl: "",
                }),
              );
            }}
            className="pop mb-6 flex flex-wrap items-end gap-2 rounded-2xl border-2 border-ink bg-card p-4"
          >
            <div className="min-w-0 flex-1 sm:min-w-40">
              <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/40">
                Insumo
              </label>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Harina"
                className="w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
              />
            </div>
            <div className="w-32">
              <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/40">
                Área
              </label>
              <input
                value={form.area}
                onChange={(e) => setForm({ ...form, area: e.target.value })}
                className="w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
              />
            </div>
            <div className="w-20">
              <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/40">
                Unidad
              </label>
              <input
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
              />
            </div>
            {(["stock", "min", "par"] as const).map((k) => (
              <div key={k} className="w-24">
                <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/40">
                  {k}
                </label>
                <input
                  type="number"
                  value={form[k]}
                  onChange={(e) => setForm({ ...form, [k]: Number(e.target.value) || 0 })}
                  className="w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
                />
              </div>
            ))}
            <div className="min-w-0 flex-1 sm:min-w-52">
              <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/40">
                Imagen del insumo
              </label>
              <input
                value={form.imageUrl}
                onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                placeholder="https://… o /manus-storage/…"
                className="w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
                inputMode="url"
              />
            </div>
            <BusyButton
              type="submit"
              busyLabel="Agregando…"
              className="pop rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-semibold text-lime-foreground"
            >
              Agregar insumo
            </BusyButton>
          </form>
        )}

        <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_auto]">
          <label className="block">
            <span className="sr-only">Buscar insumo</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por insumo o área…"
              className="w-full rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm"
            />
          </label>
          <select
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}
            className="rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold"
            aria-label="Filtrar por área"
          >
            <option value="todas">Todas las áreas</option>
            {areas.map((area) => (
              <option key={area} value={area}>
                {area}
              </option>
            ))}
          </select>
          <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-ink bg-lime/25 px-3 py-2 text-xs font-semibold sm:justify-center">
            <span>{critical} críticos</span>
            <span className="text-ink/40">·</span>
            <span>{inventory.length} insumos</span>
          </div>
        </div>

        <div className="pop-lg overflow-x-auto rounded-2xl border-2 border-ink bg-card">
          <div className="grid min-w-[720px] grid-cols-12 gap-2 border-b-2 border-ink px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/50">
            <span className="col-span-3">Insumo</span>
            <span className="col-span-2">Área</span>
            <span className="col-span-3">Stock / mín / par</span>
            <span className="col-span-2">{readOnly ? "Unidad" : "Ajuste"}</span>
            <span className="col-span-2 text-right">Estado</span>
          </div>
          {visibleInventory.map((item) => {
            const st = statusOf(item);
            return (
              <div
                key={item.id}
                className="grid min-w-[720px] grid-cols-12 items-center gap-2 border-b border-ink/15 px-4 py-3 last:border-b-0"
              >
                <span className="col-span-3 flex items-center gap-2">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      loading="lazy"
                      className="size-10 shrink-0 rounded-lg border-2 border-ink object-cover"
                    />
                  ) : (
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg border-2 border-dashed border-ink/40 text-[8px] uppercase text-ink/40">
                      Foto
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    {readOnly ? (
                      <span className="block truncate text-sm font-semibold">{item.name}</span>
                    ) : (
                      <>
                        <input
                          value={item.name}
                          onChange={(e) =>
                            void updateInventoryItem(item.id, { name: e.target.value })
                          }
                          className="w-full rounded-lg border-2 border-transparent bg-transparent text-sm font-semibold hover:border-ink/20 focus:border-ink focus:outline-none"
                        />
                        <input
                          value={imageDrafts[item.id] ?? item.imageUrl ?? ""}
                          onChange={(e) =>
                            setImageDrafts((current) => ({ ...current, [item.id]: e.target.value }))
                          }
                          onBlur={(e) => {
                            const value = e.target.value.trim();
                            const imageUrl = normalizeInventoryImageUrl(value);
                            if (value && !imageUrl) {
                              toast.error("Usa un enlace https:// o una ruta /manus-storage/.");
                              return;
                            }
                            void run(
                              () => updateInventoryItem(item.id, { imageUrl }),
                              "Imagen vinculada",
                            );
                          }}
                          placeholder="Pega el link de la foto…"
                          className="mt-0.5 w-full rounded-lg border-2 border-ink/20 bg-canvas px-1.5 py-0.5 text-[11px]"
                        />
                      </>
                    )}
                  </span>
                </span>
                <span className="col-span-2">
                  {readOnly ? (
                    <span className="text-sm text-ink/70">{item.area}</span>
                  ) : (
                    <input
                      value={item.area}
                      onChange={(e) => void updateInventoryItem(item.id, { area: e.target.value })}
                      className="w-full rounded-lg border-2 border-transparent bg-transparent text-sm text-ink/70 hover:border-ink/20 focus:border-ink focus:outline-none"
                    />
                  )}
                </span>
                <span className="col-span-3 flex items-center gap-1 text-sm">
                  {readOnly ? (
                    <span className="text-sm">
                      <span className="font-display font-bold">{item.stock}</span>
                      <span className="text-ink/50">
                        {" "}
                        / {item.min} / {item.par} {item.unit}
                      </span>
                    </span>
                  ) : (
                    <>
                      <input
                        type="number"
                        value={item.stock}
                        onChange={(e) =>
                          void updateInventoryItem(item.id, { stock: Number(e.target.value) || 0 })
                        }
                        className="w-16 rounded-lg border-2 border-ink/20 bg-canvas px-1.5 py-1 text-sm"
                      />
                      <input
                        type="number"
                        value={item.min}
                        onChange={(e) =>
                          void updateInventoryItem(item.id, { min: Number(e.target.value) || 0 })
                        }
                        className="w-16 rounded-lg border-2 border-ink/20 bg-canvas px-1.5 py-1 text-sm"
                      />
                      <input
                        type="number"
                        value={item.par}
                        onChange={(e) =>
                          void updateInventoryItem(item.id, { par: Number(e.target.value) || 0 })
                        }
                        className="w-16 rounded-lg border-2 border-ink/20 bg-canvas px-1.5 py-1 text-sm"
                      />
                      <span className="text-xs text-ink/50">{item.unit}</span>
                    </>
                  )}
                </span>
                <span className="col-span-2 flex gap-1">
                  {readOnly ? (
                    <span className="text-xs text-ink/50">{item.unit}</span>
                  ) : (
                    <>
                      <BusyButton
                        busyLabel="…"
                        onClick={() => adjustStock(item.id, -1)}
                        className="size-7 rounded-lg border-2 border-ink bg-canvas text-sm font-bold"
                      >
                        −
                      </BusyButton>
                      <BusyButton
                        busyLabel="…"
                        onClick={() => adjustStock(item.id, 1)}
                        className="size-7 rounded-lg border-2 border-ink bg-canvas text-sm font-bold"
                      >
                        +
                      </BusyButton>
                      <BusyButton
                        busyLabel="…"
                        onClick={() => run(() => deleteInventoryItem(item.id), "Insumo eliminado")}
                        className="rounded-lg border-2 border-ink bg-coral px-2 text-[11px] font-semibold text-coral-foreground"
                      >
                        Borrar
                      </BusyButton>
                    </>
                  )}
                </span>
                <span className="col-span-2 text-right">
                  <span
                    className={`rounded-full border-2 border-ink px-2.5 py-1 text-xs font-bold ${st.cls}`}
                  >
                    {st.label}
                  </span>
                </span>
              </div>
            );
          })}
          {visibleInventory.length === 0 && (
            <p className="p-6 text-center text-sm text-ink/50">Sin insumos registrados todavía.</p>
          )}
        </div>

        {/* ---------------------------------------- recetas por producto */}
        {!readOnly && (
          <section className="pop-lg mt-6 rounded-2xl border-2 border-ink bg-card p-4">
            <h3 className="font-display text-lg font-semibold">Consumo por plato (receta)</h3>
            <p className="text-sm text-ink/60">
              Define cuánto insumo gasta cada producto. Al marcar la comanda como{" "}
              <strong>entregada</strong> en cocina, ese consumo se descuenta del stock.
            </p>
            <select
              value={recipeItemId}
              onChange={(e) => setRecipeItemId(e.target.value)}
              className="mt-3 rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm font-semibold"
            >
              <option value="">Elige un producto de la carta…</option>
              {menu.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>

            {recipeItemId && (
              <div className="mt-4 space-y-2">
                {inventory.map((ins) => {
                  const row = recipeRows.find((r) => r.inventoryItemId === ins.id);
                  return (
                    <div
                      key={ins.id}
                      className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-ink/15 bg-canvas px-3 py-2"
                    >
                      <span className="min-w-40 flex-1 text-sm font-semibold">{ins.name}</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        defaultValue={row?.qty ?? 0}
                        onBlur={(e) =>
                          void run(
                            () => setRecipe(recipeItemId, ins.id, Number(e.target.value) || 0),
                            "Receta actualizada",
                          )
                        }
                        className="w-24 rounded-lg border-2 border-ink bg-card px-2 py-1 text-sm"
                      />
                      <span className="w-20 text-xs text-ink/50">{ins.unit}</span>
                    </div>
                  );
                })}
                {inventory.length === 0 && (
                  <p className="text-sm text-ink/50">
                    Primero registra insumos para armar la receta.
                  </p>
                )}
              </div>
            )}
          </section>
        )}

        {/* ------------------------------------ bitácora de movimientos */}
        <section className="pop-lg mt-6 rounded-2xl border-2 border-ink bg-card p-4">
          <h3 className="font-display text-lg font-semibold">Movimientos de stock</h3>
          <p className="text-sm text-ink/60">
            Cada entrega de cocina y cada ajuste manual queda registrado aquí para justificar el
            stock.
          </p>
          <div className="mt-3 divide-y divide-ink/10">
            {movements.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="w-14 text-xs text-ink/50">{hora(m.createdAt)}</span>
                <span className="min-w-32 flex-1 font-semibold">
                  {itemName[m.inventoryItemId]?.name ?? "Insumo"}
                </span>
                <span
                  className={`rounded-lg border-2 border-ink px-2 py-0.5 text-xs font-bold ${
                    m.delta < 0 ? "bg-coral text-coral-foreground" : "bg-lime text-lime-foreground"
                  }`}
                >
                  {m.delta > 0 ? "+" : ""}
                  {m.delta} {itemName[m.inventoryItemId]?.unit ?? ""}
                </span>
                <span className="text-xs text-ink/60">
                  {m.reason === "consumo" ? "Entrega" : "Ajuste"}
                  {m.tableCode ? ` · Mesa ${m.tableCode}` : ""}
                  {m.detail ? ` · ${m.detail}` : ""}
                  {m.actorName ? ` · ${m.actorName}` : ""}
                </span>
                {m.stockAfter !== null && (
                  <span className="ml-auto text-xs text-ink/50">Queda {m.stockAfter}</span>
                )}
              </div>
            ))}
            {movements.length === 0 && (
              <p className="py-4 text-center text-sm text-ink/50">
                Todavía no hay movimientos registrados.
              </p>
            )}
          </div>
        </section>

        <InventorySuppliersPanel items={inventory} readOnly={readOnly} />
      </div>
    </AppShell>
  );
}
