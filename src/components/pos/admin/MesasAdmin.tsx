import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BusyButton } from "@/components/pos/Loaders";
import { useMesasSelfservice } from "@/hooks/pos/use-mesas-selfservice";
import { useGarzonaje } from "@/modules/garzonaje/store";
import { TABLE_COLORS } from "@/lib/pos-data";

/* ================================================================
 * Sectores y mesas · el admin crea aquí las mesas del local
 * ============================================================== */
export function MesasAdmin() {
  const {
    sections,
    tables,
    loading,
    createSectionWithTables,
    createTable,
    updateTable,
    deleteSection,
    deleteTable,
    load,
    loaded,
  } = useGarzonaje();

  const [name, setName] = useState("");
  const [count, setCount] = useState(6);
  const [seats, setSeats] = useState(4);
  const [code, setCode] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [tableSeats, setTableSeats] = useState(4);
  const [modoSeleccion, setModoSeleccion] = useState(false);
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [borrando, setBorrando] = useState(false);
  const { cambiarMesa, activa } = useMesasSelfservice();

  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);

  // Si se borran mesas fuera de aquí, limpiamos las que ya no existen.
  useEffect(() => {
    setElegidas((prev) => prev.filter((id) => tables.some((t) => t.id === id)));
  }, [tables]);

  function alternar(id: string) {
    setElegidas((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function borrarElegidas() {
    if (elegidas.length === 0) return;
    const total = elegidas.length;
    if (!window.confirm(`¿Eliminar ${total} mesa(s)? Esta acción no se puede deshacer.`)) return;
    setBorrando(true);
    let fallidas = 0;
    for (const id of elegidas) {
      try {
        await deleteTable(id);
      } catch {
        fallidas += 1;
      }
    }
    setBorrando(false);
    setElegidas([]);
    if (fallidas === 0) toast.success(`${total} mesa(s) eliminadas 🧡`);
    else toast.error(`${total - fallidas} eliminadas · ${fallidas} no se pudieron eliminar`);
  }

  async function run(fn: () => Promise<void>, ok: string) {
    try {
      await fn();
      toast.success(`${ok} 🧡`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error");
    }
  }

  const grupos = [
    ...sections.map((s) => ({ id: s.id, name: s.name })),
    ...(tables.some((t) => !t.sectionId || !sections.some((s) => s.id === t.sectionId))
      ? [{ id: "", name: "Sin sector" }]
      : []),
  ];

  return (
    <div className="rounded-2xl border-2 border-ink bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="font-display text-lg font-semibold">Sectores y mesas</h2>
        <span className="text-[11px] text-ink/50">
          {tables.length} mesa(s) en {sections.length} sector(es)
          {loading ? " · sincronizando…" : ""}
        </span>
        {tables.length > 0 && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setModoSeleccion((v) => !v);
                setElegidas([]);
              }}
              className={`rounded-xl border-2 border-ink px-3 py-1 text-[11px] font-semibold ${
                modoSeleccion ? "bg-ink text-canvas" : "bg-canvas"
              }`}
            >
              {modoSeleccion ? "Salir de selección" : "Seleccionar varias"}
            </button>
            {modoSeleccion && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setElegidas(elegidas.length === tables.length ? [] : tables.map((t) => t.id))
                  }
                  className="rounded-xl border-2 border-ink bg-canvas px-3 py-1 text-[11px] font-semibold"
                >
                  {elegidas.length === tables.length ? "Quitar todas" : "Todas"}
                </button>
                <BusyButton
                  busyLabel="Eliminando…"
                  disabled={elegidas.length === 0 || borrando}
                  onClick={borrarElegidas}
                  className="rounded-xl border-2 border-ink bg-destructive px-3 py-1 text-[11px] font-semibold text-destructive-foreground disabled:opacity-40"
                >
                  Eliminar {elegidas.length || ""} seleccionada(s)
                </BusyButton>
              </>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            void run(
              () => createSectionWithTables({ name: name.trim(), tables: count, seats }),
              count > 0 ? `Sector creado con ${count} mesa(s)` : "Sector creado",
            ).then(() => setName(""));
          }}
          className="space-y-2"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
            Nuevo sector · crea sus mesas automáticamente
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Terraza"
              className="min-w-0 flex-1 rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
            />
            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-ink/50">
              Mesas
              <input
                type="number"
                min={0}
                max={60}
                value={count}
                onChange={(e) => setCount(Number(e.target.value) || 0)}
                className="w-16 rounded-xl border-2 border-ink bg-canvas px-2 py-2 text-sm text-ink"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-ink/50">
              Sillas
              <input
                type="number"
                min={1}
                value={seats}
                onChange={(e) => setSeats(Number(e.target.value) || 1)}
                className="w-16 rounded-xl border-2 border-ink bg-canvas px-2 py-2 text-sm text-ink"
              />
            </label>
            <BusyButton
              type="submit"
              busyLabel="Creando…"
              className="rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-semibold text-lime-foreground"
            >
              Crear
            </BusyButton>
          </div>
        </form>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!code.trim()) return;
            void run(
              () => createTable({ code: code.trim(), sectionId, seats: tableSeats }),
              "Mesa creada",
            ).then(() => setCode(""));
          }}
          className="space-y-2"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
            Mesa suelta
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="A5"
              className="w-20 rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
            />
            <select
              value={sectionId}
              onChange={(e) => setSectionId(e.target.value)}
              className="min-w-0 flex-1 rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
            >
              <option value="">Sin sector</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={tableSeats}
              onChange={(e) => setTableSeats(Number(e.target.value) || 1)}
              className="w-20 rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
            />
            <BusyButton
              type="submit"
              busyLabel="Creando…"
              className="rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-semibold text-lime-foreground"
            >
              Crear
            </BusyButton>
          </div>
        </form>
      </div>

      {tables.length === 0 ? (
        <p className="mt-4 rounded-xl border-2 border-dashed border-ink/40 p-4 text-center text-sm text-ink/55">
          Todavía no hay mesas. Crea un sector arriba y aparecerán en el mapa de mesas.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {grupos.map((g) => {
            const rows = tables.filter((t) =>
              g.id
                ? t.sectionId === g.id
                : !t.sectionId || !sections.some((s) => s.id === t.sectionId),
            );
            if (rows.length === 0 && !g.id) return null;
            return (
              <div key={g.id || "none"}>
                <div className="mb-2 flex items-center gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
                    {g.name}
                  </p>
                  {g.id && (
                    <BusyButton
                      busyLabel="…"
                      onClick={() => run(() => deleteSection(g.id), "Sector eliminado")}
                      className="rounded-lg border-2 border-ink bg-canvas px-2 py-0.5 text-[10px] font-semibold"
                    >
                      Eliminar sector
                    </BusyButton>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {rows.map((t) => (
                    <span
                      key={t.id}
                      className="flex items-center gap-2 rounded-xl border-2 border-ink bg-canvas px-2.5 py-1 text-xs font-semibold"
                    >
                      {t.code} · {t.seats}p
                      <span className="flex items-center gap-1" title="Color de la mesa">
                        {TABLE_COLORS.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            title={c.label}
                            aria-label={`Pintar ${t.code} de ${c.label}`}
                            onClick={() =>
                              run(
                                () => updateTable(t.id, { color: t.color === c.id ? null : c.id }),
                                t.color === c.id
                                  ? `Color quitado de ${t.code}`
                                  : `${t.code} ahora es ${c.label.toLowerCase()}`,
                              )
                            }
                            className={`size-11 rounded-full border-2 border-ink/60 p-2 transition-transform hover:scale-105 ${c.swatch} ${
                              t.color === c.id
                                ? "ring-2 ring-ink ring-offset-1 ring-offset-canvas"
                                : "opacity-45"
                            }`}
                          />
                        ))}
                      </span>
                      <button
                        type="button"
                        aria-pressed={activa(t.id)}
                        title="Dejar que el comensal pida solo desde esta mesa"
                        onClick={() => void cambiarMesa(t.id, !activa(t.id))}
                        className={`rounded-lg border-2 border-ink px-1.5 py-0.5 text-[10px] font-bold ${
                          activa(t.id) ? "bg-lime text-lime-foreground" : "bg-canvas text-ink/45"
                        }`}
                      >
                        Autoservicio
                      </button>
                      <BusyButton
                        busyLabel="…"
                        aria-label={`Eliminar mesa ${t.code}`}
                        title={`Eliminar mesa ${t.code}`}
                        onClick={() => run(() => deleteTable(t.id), "Mesa eliminada")}
                        className="min-h-11 min-w-11 text-lg font-bold text-ink/50"
                      >
                        ×
                      </BusyButton>
                    </span>
                  ))}
                  {rows.length === 0 && <span className="text-xs text-ink/45">Sin mesas</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
