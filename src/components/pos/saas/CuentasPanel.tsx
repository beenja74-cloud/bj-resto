/**
 * Cuentas del panel general: quién puede entrar a `/saas` y con qué rol.
 *
 * - «Dueño»: puede todo, incluido agregar o quitar cuentas.
 * - «Operador»: ve el panel y opera los locales, pero no toca las cuentas.
 *
 * Sólo el dueño ve los botones de agregar / cambiar rol / quitar.
 */
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Building2, RefreshCw, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { POS_BUTTON, POS_BUTTON_SOFT, POS_CHIP, POS_INPUT } from "@/components/pos/PosPrimitives";
import {
  eliminarCuentaPanel,
  fetchCuentasPanel,
  fetchSucursalesDeCuenta,
  guardarCuentaPanel,
  guardarSucursalesDeCuenta,
  rangoRol,
  type CuentaPanel,
  type RolPanel,
  type SaasSucursal,
} from "@/lib/saas";

const ROLES: { id: RolPanel; texto: string }[] = [
  { id: "superadmin", texto: "Superadmin (desarrollo)" },
  { id: "dueno", texto: "Dueño" },
  { id: "operador", texto: "Operador" },
];

function textoRol(rol: RolPanel): string {
  return ROLES.find((r) => r.id === rol)?.texto ?? rol;
}

/**
 * Locales que puede ver una cuenta. Sin ninguno marcado, la cuenta ve todos
 * (es lo que hace la base: lista vacía = sin límite). El superadmin nunca se
 * puede limitar, así que para esa fila no se muestra.
 */
function LocalesDeCuenta({
  correo,
  sucursales,
  onListo,
}: {
  correo: string;
  sucursales: SaasSucursal[];
  onListo: () => void;
}) {
  const [marcados, setMarcados] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let vivo = true;
    void fetchSucursalesDeCuenta(correo)
      .then((ids) => {
        if (vivo) setMarcados(ids);
      })
      .catch((e: unknown) => {
        if (vivo) setError(e instanceof Error ? e.message : "No pudimos leer los locales");
      });
    return () => {
      vivo = false;
    };
  }, [correo]);

  const alternar = (id: string) =>
    setMarcados((prev) =>
      (prev ?? []).includes(id) ? (prev ?? []).filter((x) => x !== id) : [...(prev ?? []), id],
    );

  const guardar = async () => {
    setBusy(true);
    try {
      await guardarSucursalesDeCuenta(correo, marcados ?? []);
      toast.success("Locales actualizados");
      onListo();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
    } finally {
      setBusy(false);
    }
  };

  if (error) return <p className="text-[11px] text-ink/60">{error}</p>;
  if (marcados === null) return <p className="text-[11px] text-ink/60">Cargando locales…</p>;

  return (
    <div className="w-full space-y-2 rounded-xl border-2 border-ink bg-canvas p-2">
      <p className="text-[11px] text-ink/60">
        Marca los locales que puede ver <strong>{correo}</strong>. Si no marcas ninguno, verá todos.
      </p>
      <div className="grid gap-1 sm:grid-cols-2">
        {sucursales.map((s) => (
          <label key={s.id} className="flex items-center gap-2 text-[12px]">
            <input
              type="checkbox"
              className="size-4 accent-coral"
              checked={marcados.includes(s.id)}
              onChange={() => alternar(s.id)}
            />
            <span className="min-w-0 truncate">
              {s.restaurante} · {s.nombre}
            </span>
          </label>
        ))}
        {sucursales.length === 0 && (
          <p className="text-[11px] text-ink/60">Todavía no hay locales creados.</p>
        )}
      </div>
      <button className={POS_BUTTON} disabled={busy} onClick={() => void guardar()}>
        Guardar locales
      </button>
    </div>
  );
}

export function CuentasPanel({
  rol,
  sucursales = [],
}: {
  rol: RolPanel | null;
  sucursales?: SaasSucursal[];
}) {
  // El dueño administra cuentas; el superadmin además manda sobre los dueños.
  const esDueno = rangoRol(rol) >= 2;
  const esSuper = rol === "superadmin";
  const [miCorreo, setMiCorreo] = useState("");
  const [filas, setFilas] = useState<CuentaPanel[]>([]);
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [correo, setCorreo] = useState("");
  const [rolNuevo, setRolNuevo] = useState<RolPanel>("operador");
  const [nota, setNota] = useState("");
  const [abierta, setAbierta] = useState<string | null>(null);

  const cargar = async () => {
    try {
      setFilas(await fetchCuentasPanel());
      setEstado("listo");
      setError("");
    } catch (e) {
      setEstado("error");
      setError(e instanceof Error ? e.message : "No pudimos leer las cuentas");
    }
  };

  useEffect(() => {
    void cargar();
    void supabase.auth
      .getUser()
      .then(({ data }) => setMiCorreo((data.user?.email ?? "").toLowerCase()));
    const id = window.setInterval(() => void cargar(), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const superActivos = useMemo(
    () => filas.filter((f) => f.rol === "superadmin" && f.activo).length,
    [filas],
  );

  /**
   * Cuentas protegidas: no se pueden borrar ni cambiar desde aquí.
   *  · un superadmin sólo lo toca otro superadmin
   *  · el último superadmin activo nunca se borra (nadie quedaría a cargo)
   *  · tu propia cuenta no te la puedes quitar
   */
  const protegida = (c: CuentaPanel): boolean => {
    if (c.correo.toLowerCase() === miCorreo) return true;
    if (c.rol === "superadmin" && !esSuper) return true;
    if (c.rol === "superadmin" && c.activo && superActivos <= 1) return true;
    return false;
  };

  const accion = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      await cargar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo completar");
    } finally {
      setBusy(false);
    }
  };

  const agregar = () =>
    accion(async () => {
      const limpio = correo.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(limpio)) throw new Error("Escribe un correo válido");
      await guardarCuentaPanel({ correo: limpio, rol: rolNuevo, nota: nota.trim() || null });
      setCorreo("");
      setNota("");
    }, "Cuenta agregada");

  const quitar = (c: CuentaPanel) => {
    if (!window.confirm(`¿Quitar a ${c.correo} del panel? Perderá el acceso de inmediato.`)) return;
    void accion(() => eliminarCuentaPanel(c.correo), "Cuenta quitada");
  };

  return (
    <section className="rounded-2xl border-2 border-ink bg-card p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex flex-1 items-center gap-2 font-display font-semibold">
          <ShieldCheck className="size-4" aria-hidden /> Cuentas del panel
        </p>
        <button className={POS_CHIP} onClick={() => void cargar()} disabled={busy}>
          <RefreshCw className="mr-1 inline size-3.5" /> Actualizar
        </button>
      </div>

      <p className="text-[11px] text-ink/60">
        El <strong>superadmin</strong> es el equipo de desarrollo: manda sobre todo y sólo otro
        superadmin puede cambiarlo o quitarlo. El <strong>dueño</strong> puede todo, incluido
        administrar estas cuentas. El <strong>operador</strong> ve el panel y atiende los locales,
        pero no puede agregar ni quitar a nadie.
      </p>

      {estado === "error" && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-ink bg-destructive/20 px-3 py-2 text-sm">
          <span className="flex-1">{error || "No pudimos leer las cuentas."}</span>
          <button className={POS_BUTTON_SOFT} onClick={() => void cargar()}>
            Reintentar
          </button>
        </div>
      )}

      {esDueno && (
        <div className="grid gap-2 rounded-xl border-2 border-ink bg-canvas p-2 sm:grid-cols-4">
          <input
            className={POS_INPUT}
            placeholder="Correo de la persona"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
          />
          <select
            className={POS_INPUT}
            value={rolNuevo}
            onChange={(e) => setRolNuevo(e.target.value as RolPanel)}
          >
            {ROLES.filter((r) => r.id !== "superadmin" || esSuper).map((r) => (
              <option key={r.id} value={r.id}>
                {r.texto}
              </option>
            ))}
          </select>
          <input
            className={POS_INPUT}
            placeholder="Nota (opcional)"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
          />
          <button className={POS_BUTTON} disabled={busy} onClick={() => void agregar()}>
            <UserPlus className="mr-1 inline size-4" /> Agregar
          </button>
        </div>
      )}

      {estado === "cargando" && <p className="text-[11px] text-ink/60">Cargando cuentas…</p>}
      {estado === "listo" && filas.length === 0 && (
        <p className="text-[11px] text-ink/60">Todavía no hay cuentas registradas.</p>
      )}

      <div className="space-y-1">
        {filas.map((c) => (
          <div
            key={c.correo}
            className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-ink/15 px-2 py-1.5"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{c.correo}</span>
              <span className="block truncate text-[11px] text-ink/60">
                {textoRol(c.rol)}
                {c.activo ? "" : " · apagada"}
                {c.tiene_cuenta ? "" : " · aún no ha entrado"}
                {c.nota ? ` · ${c.nota}` : ""}
              </span>
            </span>

            {esDueno && !protegida(c) ? (
              <>
                <select
                  className="rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-[11px] font-semibold"
                  value={c.rol}
                  disabled={busy}
                  onChange={(e) =>
                    void accion(
                      () =>
                        guardarCuentaPanel({
                          correo: c.correo,
                          rol: e.target.value as RolPanel,
                          activo: c.activo,
                          nota: c.nota,
                        }),
                      "Rol actualizado",
                    )
                  }
                >
                  {ROLES.filter((r) => r.id !== "superadmin" || esSuper).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.texto}
                    </option>
                  ))}
                </select>
                <button
                  className={POS_CHIP}
                  disabled={busy}
                  onClick={() =>
                    void accion(
                      () =>
                        guardarCuentaPanel({
                          correo: c.correo,
                          rol: c.rol,
                          activo: !c.activo,
                          nota: c.nota,
                        }),
                      c.activo ? "Cuenta apagada" : "Cuenta encendida",
                    )
                  }
                >
                  {c.activo ? "Apagar" : "Encender"}
                </button>
                <button
                  className={POS_CHIP}
                  disabled={busy}
                  onClick={() => setAbierta((a) => (a === c.correo ? null : c.correo))}
                >
                  <Building2 className="mr-1 inline size-3.5" /> Locales
                </button>
                <button
                  className={POS_CHIP}
                  disabled={busy}
                  onClick={() => quitar(c)}
                  aria-label={`Quitar a ${c.correo}`}
                >
                  <Trash2 className="inline size-3.5" />
                </button>
              </>
            ) : (
              <span className={POS_CHIP} title={protegida(c) ? "Cuenta protegida" : undefined}>
                {textoRol(c.rol)}
                {protegida(c) ? " · protegida" : ""}
              </span>
            )}

            {abierta === c.correo && c.rol !== "superadmin" && (
              <LocalesDeCuenta
                correo={c.correo}
                sucursales={sucursales}
                onListo={() => setAbierta(null)}
              />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
