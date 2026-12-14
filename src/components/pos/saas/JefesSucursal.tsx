import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Building2, Crown, KeyRound, Link2, Lock, UserPlus } from "lucide-react";
import {
  asignarJefe,
  fetchJefes,
  guardarVistas,
  type JefeSucursal,
  type SaasSucursal,
} from "@/lib/saas";
import { VIEWS, type ViewKey } from "@/lib/access";

const input = "w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm";
const btn = "rounded-xl border-2 border-ink bg-butter px-3 py-2 text-sm font-semibold";
const chip = "rounded-lg border-2 border-ink bg-card px-2 py-1 text-[11px] font-semibold";

/**
 * Jefes de sucursal y vistas contratadas.
 *
 * El plan del local (qué vistas están contratadas) se administra en la ficha
 * de equipo. Aquí sólo se asignan jefes y se les dan vistas, siempre dentro
 * de ese plan: lo que el plan no incluye aparece con candado.
 */
export function JefesSucursal({
  s,
  sucursales = [],
  onChange,
}: {
  s: SaasSucursal;
  /** Todas las sucursales del servicio, para vincular a un jefe con varios locales. */
  sucursales?: SaasSucursal[];
  onChange: () => void;
}) {
  const [jefes, setJefes] = useState<JefeSucursal[]>([]);
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");
  const [busy, setBusy] = useState(false);
  const [nuevo, setNuevo] = useState(false);
  const [nombre, setNombre] = useState("");
  const [pin, setPin] = useState("");
  /** Otros locales a los que se vincula el mismo jefe (mismo nombre y PIN). */
  const [extras, setExtras] = useState<string[]>([]);
  const [vinculando, setVinculando] = useState<JefeSucursal | null>(null);
  const [pinVinculo, setPinVinculo] = useState("");
  const [destinos, setDestinos] = useState<string[]>([]);

  const otras = sucursales.filter((x) => x.id !== s.id);
  const nombreLocal = (id: string) => {
    const x = sucursales.find((v) => v.id === id);
    return x ? `${x.restaurante} · ${x.nombre}` : "local";
  };
  const planDe = (id: string) =>
    sucursales.find((x) => x.id === id)?.vistas_plan ?? VIEWS.map((v) => v.key);
  const toggle = (lista: string[], id: string) =>
    lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id];

  const plan = s.vistas_plan ?? VIEWS.map((v) => v.key);

  const cargar = async () => {
    try {
      setJefes(await fetchJefes(s.id));
      setEstado("listo");
    } catch (e) {
      setEstado("error");
      toast.error(e instanceof Error ? e.message : "No pudimos leer los jefes");
    }
  };

  useEffect(() => {
    void cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.id]);

  const accion = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      await cargar();
      onChange();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo completar");
    } finally {
      setBusy(false);
    }
  };

  const toggleVista = (j: JefeSucursal, key: ViewKey) => {
    if (!plan.includes(key)) {
      toast.error("Esa vista no está en el plan de este local");
      return;
    }
    const siguiente = j.views.includes(key) ? j.views.filter((v) => v !== key) : [...j.views, key];
    void accion(() => guardarVistas(j.id, siguiente), "Vistas actualizadas");
  };

  const crear = () =>
    accion(
      async () => {
        if (!nombre.trim()) throw new Error("Escribe el nombre del jefe");
        if (!/^\d{6,8}$/.test(pin)) throw new Error("El PIN debe tener entre 6 y 8 dígitos");
        await asignarJefe({ sucursalId: s.id, nombre: nombre.trim(), pin, views: plan });
        for (const id of extras) {
          await asignarJefe({ sucursalId: id, nombre: nombre.trim(), pin, views: planDe(id) });
        }
        setNombre("");
        setPin("");
        setExtras([]);
        setNuevo(false);
      },
      extras.length ? `Jefe asignado a ${extras.length + 1} locales` : "Jefe de sucursal asignado",
    );

  const vincular = () =>
    accion(async () => {
      const j = vinculando;
      if (!j) return;
      if (destinos.length === 0) throw new Error("Elige al menos un local");
      if (!/^\d{6,8}$/.test(pinVinculo)) throw new Error("El PIN debe tener entre 6 y 8 dígitos");
      for (const id of destinos) {
        await asignarJefe({ sucursalId: id, nombre: j.name, pin: pinVinculo, views: planDe(id) });
      }
      setVinculando(null);
      setDestinos([]);
      setPinVinculo("");
    }, "Jefe vinculado a los locales elegidos");

  return (
    <div className="space-y-3 border-t-2 border-ink/15 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex flex-1 items-center gap-2 font-display text-sm font-semibold">
          <Crown className="size-4" aria-hidden /> Jefes de {s.nombre}
        </p>
        <button className={chip} onClick={() => setNuevo((v) => !v)}>
          <UserPlus className="mr-1 inline size-3.5" /> {nuevo ? "Cancelar" : "Asignar jefe"}
        </button>
      </div>

      {nuevo && (
        <div className="grid gap-2 rounded-xl border-2 border-ink bg-canvas p-2 sm:grid-cols-3">
          <input
            className={input}
            placeholder="Nombre del jefe"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
          />
          <input
            className={input}
            inputMode="numeric"
            placeholder="PIN (6 a 8 dígitos)"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
          />
          <button className={btn} disabled={busy} onClick={() => void crear()}>
            <KeyRound className="mr-1 inline size-3.5" /> Guardar
          </button>
          {otras.length > 0 && (
            <div className="space-y-1.5 sm:col-span-3">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-ink/70">
                <Building2 className="size-3.5" aria-hidden /> ¿Manda en más de un local? Marca sus
                otras sucursales (mismo nombre y mismo PIN)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {otras.map((x) => (
                  <button
                    key={x.id}
                    type="button"
                    onClick={() => setExtras((l) => toggle(l, x.id))}
                    className={`rounded-lg border-2 border-ink px-2 py-1 text-[11px] font-semibold ${
                      extras.includes(x.id) ? "bg-butter" : "bg-card text-ink/60"
                    }`}
                  >
                    {x.restaurante} · {x.nombre}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {estado === "cargando" && <p className="text-[11px] text-ink/60">Cargando jefes…</p>}
      {estado === "error" && (
        <button className={chip} onClick={() => void cargar()}>
          Volver a intentar
        </button>
      )}
      {estado === "listo" && jefes.length === 0 && (
        <p className="text-[11px] text-ink/60">
          Este local todavía no tiene jefe. Asigna uno y recibirá las vistas del plan.
        </p>
      )}

      <div className="space-y-2">
        {jefes.map((j) => (
          <div key={j.id} className="space-y-1.5 rounded-xl border-2 border-ink/15 p-2">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Crown className="size-3.5" aria-hidden />
              {j.name}
              {!j.active && (
                <span className="text-[11px] font-semibold text-coral">suspendido</span>
              )}
              <span className="ml-auto text-[11px] font-normal text-ink/60">
                {j.views.length} vista(s)
              </span>
              {otras.length > 0 && (
                <button
                  className={chip}
                  onClick={() => {
                    setVinculando(vinculando?.id === j.id ? null : j);
                    setDestinos([]);
                    setPinVinculo("");
                  }}
                >
                  <Link2 className="mr-1 inline size-3" aria-hidden />
                  {vinculando?.id === j.id ? "Cancelar" : "Otros locales"}
                </button>
              )}
            </p>

            {vinculando?.id === j.id && (
              <div className="space-y-2 rounded-xl border-2 border-ink bg-canvas p-2">
                <p className="text-[11px] font-semibold text-ink/70">
                  {j.name} podrá entrar también a estos locales con el mismo PIN. Al ingresar elige
                  en cuál trabaja.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {otras.map((x) => (
                    <button
                      key={x.id}
                      type="button"
                      onClick={() => setDestinos((l) => toggle(l, x.id))}
                      className={`rounded-lg border-2 border-ink px-2 py-1 text-[11px] font-semibold ${
                        destinos.includes(x.id) ? "bg-butter" : "bg-card text-ink/60"
                      }`}
                    >
                      {x.restaurante} · {x.nombre}
                    </button>
                  ))}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    className={input}
                    inputMode="numeric"
                    placeholder="PIN para esos locales (6 a 8 dígitos)"
                    value={pinVinculo}
                    onChange={(e) => setPinVinculo(e.target.value.replace(/\D/g, "").slice(0, 8))}
                  />
                  <button className={btn} disabled={busy} onClick={() => void vincular()}>
                    <Link2 className="mr-1 inline size-3.5" aria-hidden />
                    Vincular {destinos.length > 0 ? `a ${destinos.length} local(es)` : ""}
                  </button>
                </div>
                {destinos.length > 0 && (
                  <p className="text-[11px] text-ink/60">{destinos.map(nombreLocal).join(" · ")}</p>
                )}
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {VIEWS.map((v) => {
                const dentro = plan.includes(v.key);
                const tiene = j.views.includes(v.key);
                return (
                  <button
                    key={v.key}
                    disabled={busy || !dentro}
                    title={dentro ? v.label : "No incluida en el plan de este local"}
                    onClick={() => toggleVista(j, v.key)}
                    className={`rounded-lg border-2 px-2 py-1 text-[11px] font-semibold transition-transform active:translate-y-0.5 ${
                      !dentro
                        ? "border-ink/20 bg-card text-ink/35"
                        : tiene
                          ? "border-ink bg-butter"
                          : "border-ink bg-card text-ink/60"
                    }`}
                  >
                    {!dentro && <Lock className="mr-1 inline size-3" aria-hidden />}
                    {v.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
