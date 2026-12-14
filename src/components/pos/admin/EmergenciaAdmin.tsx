import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BusyButton } from "@/components/pos/Loaders";
import {
  clearEmergencyPin,
  emergencyLog,
  hasEmergencyPin,
  reconcileEmergencyLog,
  setEmergencyPin,
} from "@/lib/emergency";
import { deviceName } from "@/lib/device";

/**
 * PIN maestro de emergencia de ESTE equipo.
 *
 * Sirve sólo cuando no hay internet: permite abrir un turno temporal y
 * auditado para que nadie quede sin poder tomar pedidos durante un corte.
 * Se guarda hasheado en el equipo, nunca viaja ni se muestra en claro.
 */
export function EmergenciaAdmin() {
  const [pin, setPin] = useState("");
  const [repeat, setRepeat] = useState("");
  const [configurado, setConfigurado] = useState(false);
  const [equipo, setEquipo] = useState("");
  const [log, setLog] = useState<ReturnType<typeof emergencyLog>>([]);

  useEffect(() => {
    setConfigurado(hasEmergencyPin());
    setEquipo(deviceName());
    setLog(emergencyLog());
  }, []);

  async function guardar() {
    if (pin !== repeat) {
      toast.error("Los dos PIN no coinciden");
      return;
    }
    try {
      await setEmergencyPin(pin);
      setConfigurado(true);
      setPin("");
      setRepeat("");
      toast.success("PIN de emergencia guardado en este equipo");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
    }
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="rounded-2xl border-2 border-ink bg-card p-4">
        <h2 className="font-display text-lg font-semibold">PIN de emergencia · {equipo}</h2>
        <p className="mt-1 text-sm text-ink/70">
          Sólo funciona sin conexión. Abre un turno temporal de garzón (8 horas), sin permisos de
          administrador, y deja registro del equipo, la hora y el nombre declarado.
        </p>
        <p className="mt-2 text-[12px] font-semibold">
          Estado: {configurado ? "configurado en este equipo" : "sin configurar"}
        </p>

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <input
            type="password"
            inputMode="numeric"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="PIN nuevo (6 a 8 dígitos)"
            className="rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
          />
          <input
            type="password"
            inputMode="numeric"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            placeholder="Repetir PIN"
            className="rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <BusyButton
            busyLabel="Guardando…"
            onClick={guardar}
            className="pop rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-semibold"
          >
            Guardar PIN
          </BusyButton>
          {configurado && (
            <button
              onClick={() => {
                clearEmergencyPin();
                setConfigurado(false);
                toast.success("PIN de emergencia eliminado de este equipo");
              }}
              className="rounded-xl border-2 border-ink bg-coral px-4 py-2 text-sm font-semibold text-coral-foreground"
            >
              Quitar PIN
            </button>
          )}
        </div>
      </div>

      <div className="rounded-2xl border-2 border-ink bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-semibold">Ingresos de emergencia</h3>
          {log.some((e) => !e.reconciled) && (
            <button
              onClick={() => {
                reconcileEmergencyLog();
                setLog(emergencyLog());
              }}
              className="rounded-lg border-2 border-ink bg-butter px-3 py-1 text-xs font-semibold"
            >
              Marcar como revisados
            </button>
          )}
        </div>
        {log.length === 0 ? (
          <p className="mt-2 text-sm text-ink/60">Nunca se usó en este equipo.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-[12px]">
            {log
              .slice()
              .reverse()
              .map((e) => (
                <li key={`${e.at}-${e.person}`} className="flex justify-between gap-2">
                  <span className="truncate">
                    {new Date(e.at).toLocaleString("es-CL")} · {e.person} · {e.deviceName}
                  </span>
                  <span className="font-semibold">{e.reconciled ? "revisado" : "pendiente"}</span>
                </li>
              ))}
          </ul>
        )}
      </div>
    </div>
  );
}
