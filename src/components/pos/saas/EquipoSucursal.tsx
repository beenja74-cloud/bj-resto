import { StaffEntryShare } from "@/components/pos/StaffEntryShare";
import { anyErrorMessage } from "@/lib/db-errors";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { KeyRound, Lock, Power, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";
import {
  cambiarPinEmpleado,
  crearEmpleado,
  eliminarEmpleado,
  fetchEquipo,
  guardarEmpleado,
  guardarRutEmpleado,
  guardarPlan,
  guardarVistas,
  type SaasEmpleado,
  type SaasSucursal,
} from "@/lib/saas";
import {
  DEFAULT_VIEWS,
  PLANES,
  ROLES as ROLES_APP,
  ROLE_LABEL,
  VIEWS,
  dentroDelRol,
  fueraDelPlan,
  type AppRole,
  type ViewKey,
} from "@/lib/access";
import { nextViews } from "@/lib/staff-views";
import { sanitizeTransportText, SENSITIVE_INPUT_LIMITS } from "@/lib/input-sanitize";

const input = "w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm";
const btn = "rounded-xl border-2 border-ink bg-butter px-3 py-2 text-sm font-semibold";
const btnSoft = "rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold";
const chip = "rounded-lg border-2 border-ink bg-card px-2 py-1 text-[11px] font-semibold";

const ROLES: AppRole[] = ROLES_APP;

/**
 * Ficha de equipo de una sucursal, desde el panel general.
 *
 * Aquí vive todo lo del personal de un local:
 *  · el PLAN del local (qué vistas están contratadas), que manda sobre todos
 *  · el personal: alta, rol, PIN, permisos, encendido y baja
 *
 * El dueño del software puede crear personal, cambiar su PIN, decidir qué ve
 * cada persona, activarlo o apagarlo y eliminarlo sin pisar los PIN de otros
 * locales (cada sucursal tiene sus propios PIN: dos personas de locales
 * distintos pueden repetirlo).
 */
export function EquipoSucursal({ s, onChange }: { s: SaasSucursal; onChange?: () => void }) {
  const sucursalId = s.id;
  const nombre = `${s.restaurante} · ${s.nombre}`;
  const plan = s.vistas_plan ?? VIEWS.map((v) => v.key);
  const [filas, setFilas] = useState<SaasEmpleado[]>([]);
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");
  const [busy, setBusy] = useState(false);
  const [nuevo, setNuevo] = useState(false);
  const [nombreNuevo, setNombreNuevo] = useState("");
  const [rolNuevo, setRolNuevo] = useState<AppRole>("garzon");
  const [pinNuevo, setPinNuevo] = useState("");
  const [rutNuevo, setRutNuevo] = useState("");
  const [permisos, setPermisos] = useState<string | null>(null);
  const cargar = async () => {
    try {
      setFilas(await fetchEquipo(sucursalId));
      setEstado("listo");
    } catch (e) {
      setEstado("error");
      toast.error(anyErrorMessage(e, "No pudimos leer el equipo"));
    }
  };

  useEffect(() => {
    void cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sucursalId]);

  const accion = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      await cargar();
      onChange?.();
    } catch (e) {
      toast.error(anyErrorMessage(e, "No se pudo completar"));
    } finally {
      setBusy(false);
    }
  };

  /** Plan del local: qué vistas están contratadas (manda sobre el equipo). */
  const togglePlan = (key: ViewKey) => {
    const dentro = plan.includes(key);
    const siguiente = dentro ? plan.filter((v) => v !== key) : [...plan, key];
    void accion(
      () => guardarPlan({ sucursalId, views: siguiente }),
      dentro ? "Vista quitada del plan" : "Vista incluida en el plan",
    );
  };

  const aplicarPlan = (id: string) => {
    const p = PLANES.find((x) => x.id === id);
    if (!p) return;
    void accion(
      () => guardarPlan({ sucursalId, plan: p.id, views: p.views }),
      `Plan ${p.label} aplicado`,
    );
  };

  const crear = () =>
    accion(async () => {
      if (!nombreNuevo.trim()) throw new Error("Escribe el nombre");
      await crearEmpleado({
        sucursalId,
        nombre: sanitizeTransportText(nombreNuevo, SENSITIVE_INPUT_LIMITS.name).trim(),
        rol: rolNuevo,
        pin: sanitizeTransportText(pinNuevo, SENSITIVE_INPUT_LIMITS.pin),
        rut: sanitizeTransportText(rutNuevo, SENSITIVE_INPUT_LIMITS.rut),
        views: DEFAULT_VIEWS[rolNuevo],
      });
      setNombreNuevo("");
      setPinNuevo("");
      setRutNuevo("");
      setNuevo(false);
    }, "Persona agregada");

  const asignarRut = (f: SaasEmpleado) => {
    const value = window.prompt(`RUT de ${f.name} (el PIN seguirá siendo necesario)`);
    if (value === null) return;
    void accion(
      () => guardarRutEmpleado(f.id, sanitizeTransportText(value, SENSITIVE_INPUT_LIMITS.rut)),
      "RUT guardado; el PIN sigue siendo obligatorio",
    );
  };

  const pedirPin = (f: SaasEmpleado) => {
    const pin = sanitizeTransportText(
      window.prompt(`PIN nuevo para ${f.name} (6 a 8 dígitos)`) ?? "",
      SENSITIVE_INPUT_LIMITS.pin,
    );
    if (!pin) return;
    void accion(() => cambiarPinEmpleado(f.id, pin), "PIN cambiado");
  };

  const borrar = (f: SaasEmpleado) => {
    if (!window.confirm(`¿Eliminar a ${f.name} de ${nombre}?`)) return;
    void accion(() => eliminarEmpleado(f.id), "Persona eliminada");
  };

  return (
    <div className="space-y-2 border-t-2 border-ink/15 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex flex-1 items-center gap-2 font-display text-sm font-semibold">
          <Users className="size-4" aria-hidden /> Equipo de {nombre}
        </p>
        <select
          className="rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-[11px] font-semibold"
          value={s.plan ?? "full"}
          disabled={busy}
          onChange={(e) => aplicarPlan(e.target.value)}
        >
          {PLANES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <button className={chip} onClick={() => setNuevo((v) => !v)}>
          <UserPlus className="mr-1 inline size-3.5" /> {nuevo ? "Cancelar" : "Agregar"}
        </button>
      </div>

      <StaffEntryShare slug={s.slug} nombre={nombre} />

      {/* Plan del local: lo que no está contratado queda con candado para todos,
          incluido el jefe del local. */}
      <div className="space-y-1.5 rounded-xl border-2 border-ink/15 p-2">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-ink/70">
          <ShieldCheck className="size-3.5" aria-hidden /> Vistas contratadas por este local
        </p>
        <div className="flex flex-wrap gap-1.5">
          {VIEWS.map((v) => {
            const dentro = plan.includes(v.key);
            return (
              <button
                key={v.key}
                disabled={busy}
                onClick={() => togglePlan(v.key)}
                className={`rounded-lg border-2 border-ink px-2 py-1 text-[11px] font-semibold transition-transform active:translate-y-0.5 ${
                  dentro ? "bg-lime/60" : "bg-card text-ink/50"
                }`}
              >
                {!dentro && <Lock className="mr-1 inline size-3" aria-hidden />}
                {v.label}
              </button>
            );
          })}
        </div>
      </div>

      {nuevo && (
        <div className="grid gap-2 rounded-xl border-2 border-ink bg-canvas p-2 sm:grid-cols-5">
          <input
            className={input}
            placeholder="Nombre"
            value={nombreNuevo}
            onChange={(e) => setNombreNuevo(e.target.value)}
          />
          <select
            className={input}
            value={rolNuevo}
            onChange={(e) => setRolNuevo(e.target.value as AppRole)}
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
          <input
            className={input}
            autoComplete="off"
            placeholder="RUT del trabajador"
            value={rutNuevo}
            maxLength={SENSITIVE_INPUT_LIMITS.rut}
            onChange={(e) =>
              setRutNuevo(sanitizeTransportText(e.target.value, SENSITIVE_INPUT_LIMITS.rut))
            }
          />
          <input
            className={input}
            inputMode="numeric"
            placeholder="PIN (6 a 8 dígitos)"
            value={pinNuevo}
            maxLength={SENSITIVE_INPUT_LIMITS.pin}
            onChange={(e) =>
              setPinNuevo(sanitizeTransportText(e.target.value, SENSITIVE_INPUT_LIMITS.pin))
            }
          />
          <button className={btn} disabled={busy} onClick={() => void crear()}>
            Guardar
          </button>
        </div>
      )}

      {estado === "cargando" && <p className="text-[11px] text-ink/60">Cargando equipo…</p>}
      {estado === "error" && (
        <button className={btnSoft} onClick={() => void cargar()}>
          Volver a intentar
        </button>
      )}
      {estado === "listo" && filas.length === 0 && (
        <p className="text-[11px] text-ink/60">Esta sucursal todavía no tiene personal.</p>
      )}

      <div className="space-y-1">
        {filas.map((f) => (
          <div key={f.id} className="rounded-xl border-2 border-ink/15 px-2 py-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{f.name}</span>
                <span className="block text-[11px] text-ink/60">
                  {ROLE_LABEL[f.role]} · {f.tiene_pin ? "con PIN" : "sin PIN"}
                  {` · ${f.rut_configurado ? "con RUT" : "falta RUT"}`}
                  {f.active ? "" : " · apagado"}
                </span>
              </span>
              <select
                className="rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-[11px] font-semibold"
                value={f.role}
                disabled={busy}
                onChange={(e) =>
                  void accion(
                    () =>
                      guardarEmpleado({
                        staffId: f.id,
                        rol: e.target.value as AppRole,
                        views: DEFAULT_VIEWS[e.target.value as AppRole],
                      }),
                    "Rol actualizado",
                  )
                }
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </select>
              <button
                className={chip}
                onClick={() => setPermisos((v) => (v === f.id ? null : f.id))}
              >
                <ShieldCheck className="mr-1 inline size-3.5" /> Permisos
              </button>
              <button className={chip} disabled={busy} onClick={() => pedirPin(f)}>
                <KeyRound className="mr-1 inline size-3.5" /> PIN
              </button>
              <button className={chip} disabled={busy} onClick={() => asignarRut(f)}>
                RUT
              </button>
              <button
                className={chip}
                disabled={busy}
                onClick={() =>
                  void accion(
                    () => guardarEmpleado({ staffId: f.id, activo: !f.active }),
                    f.active ? "Persona apagada" : "Persona activada",
                  )
                }
              >
                <Power className="mr-1 inline size-3.5" /> {f.active ? "Apagar" : "Activar"}
              </button>
              <button
                className={chip}
                disabled={busy}
                onClick={() => borrar(f)}
                aria-label="Eliminar"
              >
                <Trash2 className="inline size-3.5" />
              </button>
            </div>

            {permisos === f.id && (
              <div className="mt-2 space-y-1 rounded-xl border-2 border-ink/15 bg-canvas p-2">
                <p className="text-[11px] text-ink/60">
                  Marca lo que puede ver {f.name} dentro del terminal. Lo que no corresponde a su
                  puesto o no está en el plan del local queda bloqueado.
                </p>
                <div className="flex flex-wrap gap-1">
                  {VIEWS.map((v) => {
                    const actuales = (
                      f.views.length ? f.views : DEFAULT_VIEWS[f.role]
                    ) as ViewKey[];
                    const activa = actuales.includes(v.key);
                    const bloqueada = !dentroDelRol(f.role, v.key) || fueraDelPlan(plan, v.key);
                    return (
                      <button
                        key={v.key}
                        disabled={busy || bloqueada}
                        title={
                          bloqueada
                            ? "No disponible para este puesto o fuera del plan del local"
                            : undefined
                        }
                        onClick={() =>
                          void accion(
                            () => guardarVistas(f.id, nextViews(actuales, v.key)),
                            "Permisos guardados",
                          )
                        }
                        className={`rounded-lg border-2 border-ink px-2 py-1 text-[11px] font-semibold ${
                          bloqueada
                            ? "cursor-not-allowed border-ink/20 bg-card text-ink/35"
                            : activa
                              ? "bg-lime/60"
                              : "bg-card"
                        }`}
                      >
                        {v.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
