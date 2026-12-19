import { useEffect, useMemo, useState } from "react";
import { ExternalLink, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { fetchEquipo, type SaasEmpleado, type SaasSucursal } from "@/lib/saas";
import { ROLE_LABEL, type AppRole } from "@/lib/access";

const card = "rounded-2xl border-2 border-ink bg-card p-4";
const input = "w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm";
const btn = "rounded-xl border-2 border-ink bg-butter px-3 py-2 text-sm font-semibold";
const btnSoft = "rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold";

type Filtro = "todos" | "listos" | "falta_rut" | "apagados";

type Fila = SaasEmpleado & {
  sucursalId: string;
  sucursalNombre: string;
  restaurante: string;
  slug: string;
};

function rolSeguro(role: AppRole): string {
  return ROLE_LABEL[role] ?? role;
}

/**
 * Directorio de QA del DevTeam. Deliberadamente no intenta mostrar el RUT:
 * la base sólo conserva su HMAC y el RPC administrativo devuelve el booleano
 * rut_configurado. Esto permite probar cobertura de acceso sin convertir el
 * panel en un exportador de identificadores personales.
 */
export function QaAccessViewer({ sucursales }: { sucursales: SaasSucursal[] }) {
  const [filas, setFilas] = useState<Fila[]>([]);
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");

  const cargar = async () => {
    setEstado("cargando");
    try {
      const grupos = await Promise.all(
        sucursales.map(async (s) => {
          const equipo = await fetchEquipo(s.id);
          return equipo.map((f) => ({
            ...f,
            sucursalId: s.id,
            sucursalNombre: s.nombre,
            restaurante: s.restaurante,
            slug: s.slug,
          }));
        }),
      );
      setFilas(grupos.flat());
      setEstado("listo");
    } catch (error) {
      setEstado("error");
      toast.error(error instanceof Error ? error.message : "No pudimos cargar el directorio QA");
    }
  };

  useEffect(() => {
    void cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sucursales]);

  const visibles = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return filas.filter((f) => {
      if (filtro === "listos" && (!f.active || !f.tiene_pin || !f.rut_configurado)) return false;
      if (filtro === "falta_rut" && f.rut_configurado) return false;
      if (filtro === "apagados" && f.active) return false;
      if (!q) return true;
      return `${f.name} ${f.restaurante} ${f.sucursalNombre} ${f.role}`.toLowerCase().includes(q);
    });
  }, [busca, filas, filtro]);

  return (
    <section className="space-y-3">
      <div className={card}>
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 font-display font-semibold">
              <ShieldCheck className="size-4" aria-hidden /> Visualizador QA de accesos
            </p>
            <p className="mt-1 max-w-3xl text-sm text-ink/65">
              Revisa quién está listo para probar cada flujo por sucursal. El RUT completo y los
              PINes nunca se muestran: sólo verás si están configurados. Para probar el ingreso usa
              el botón y escribe las credenciales por el canal autorizado.
            </p>
          </div>
          <button
            className={btnSoft}
            disabled={estado === "cargando"}
            onClick={() => void cargar()}
          >
            <RefreshCw
              className={`mr-1 inline size-3.5 ${estado === "cargando" ? "animate-spin" : ""}`}
              aria-hidden
            />
            Actualizar
          </button>
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <label className="relative block">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink/50"
              aria-hidden
            />
            <input
              className={`${input} pl-9`}
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por persona, restaurante o sucursal"
            />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(["todos", "listos", "falta_rut", "apagados"] as Filtro[]).map((key) => (
              <button
                key={key}
                className={`rounded-lg border-2 border-ink px-2 py-1 text-[11px] font-semibold ${filtro === key ? "bg-lime/60" : "bg-card"}`}
                onClick={() => setFiltro(key)}
              >
                {key === "todos"
                  ? "Todos"
                  : key === "listos"
                    ? "Listos"
                    : key === "falta_rut"
                      ? "Falta RUT"
                      : "Apagados"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {estado === "cargando" && <p className="text-sm text-ink/60">Cargando accesos…</p>}
      {estado === "error" && (
        <button className={btnSoft} onClick={() => void cargar()}>
          Volver a intentar
        </button>
      )}
      {estado === "listo" && (
        <div className="overflow-x-auto rounded-2xl border-2 border-ink bg-card">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b-2 border-ink/15 text-[11px] uppercase tracking-wide text-ink/55">
              <tr>
                <th className="px-3 py-2">Persona</th>
                <th className="px-3 py-2">Sucursal</th>
                <th className="px-3 py-2">Rol</th>
                <th className="px-3 py-2">Credenciales</th>
                <th className="px-3 py-2">Prueba</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((f) => (
                <tr
                  key={`${f.sucursalId}:${f.id}`}
                  className="border-b border-ink/10 last:border-0"
                >
                  <td className="px-3 py-2 font-semibold">{f.name}</td>
                  <td className="px-3 py-2">
                    {f.restaurante} · {f.sucursalNombre}
                  </td>
                  <td className="px-3 py-2">{rolSeguro(f.role)}</td>
                  <td className="px-3 py-2 text-xs">
                    <span className={f.active ? "text-lime-foreground" : "text-ink/50"}>
                      {f.active ? "Activo" : "Apagado"}
                    </span>
                    {` · ${f.tiene_pin ? "PIN configurado" : "falta PIN"}`}
                    {` · ${f.rut_configurado ? "RUT configurado (oculto)" : "falta RUT"}`}
                  </td>
                  <td className="px-3 py-2">
                    <a
                      className={`${btn} inline-flex items-center gap-1`}
                      href={`/entrar?sucursal=${encodeURIComponent(f.slug)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Abrir ingreso <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visibles.length === 0 && (
            <p className="px-3 py-5 text-sm text-ink/60">
              No hay personas que coincidan con el filtro.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
