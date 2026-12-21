import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Gift, Lock, X } from "lucide-react";
import {
  fetchAlertas,
  salirDeSucursal,
  sucursalActiva,
  fetchEstado,
  marcarAlertaVista,
  puedeOperar,
  type SaasAlerta,
  type SaasEstado,
} from "@/lib/saas";
import { SessionControls } from "@/components/pos/SessionControls";
import { Button } from "@/components/ui/button";
import { useSaasAdmin } from "@/hooks/use-saas-admin";

/**
 * Portero del servicio: consulta el estado de la sucursal (plan por día) y,
 * si hoy no está pagado o el dueño del sistema la apagó, bloquea la app.
 * El equipo del servicio (súper admin) entra igual para auditar o reactivar,
 * pero ve un aviso claro de que el local está pausado.
 */
export function SaasGate({ onLeaving }: { onLeaving?: () => () => void }) {
  const [estado, setEstado] = useState<SaasEstado | null>(null);
  const [alertas, setAlertas] = useState<SaasAlerta[]>([]);
  const esEquipo = useSaasAdmin();

  const refrescar = useCallback(async () => {
    const e = await fetchEstado();
    setEstado(e);
    if (e) setAlertas(await fetchAlertas(e.sucursal_id));
  }, []);

  useEffect(() => {
    void refrescar();
    const id = setInterval(() => void refrescar(), 2 * 60 * 1000);
    return () => clearInterval(id);
  }, [refrescar]);

  const cerrarAlerta = async (id: string) => {
    setAlertas((prev) => prev.filter((a) => a.id !== id));
    await marcarAlertaVista(id);
  };

  const bloqueado = estado && !puedeOperar(estado);

  if (bloqueado && !esEquipo) {
    return (
      <div className="fixed inset-0 z-[100] grid place-items-center bg-ink/90 px-6 text-center">
        <div className="max-w-md space-y-4 rounded-2xl border-2 border-ink bg-card p-8">
          <Lock className="mx-auto size-10" aria-hidden />
          <h1 className="font-display text-2xl font-bold">Servicio pausado</h1>
          <p className="text-sm text-ink/70">
            {estado.activa
              ? `El día de hoy aún no está activado para ${estado.nombre}. Activa tu día para seguir vendiendo.`
              : `${estado.nombre} está suspendida temporalmente. Comunícate con soporte para reactivarla.`}
          </p>
          <Button variant="outline" onClick={() => void refrescar()}>
            Volver a revisar
          </Button>
          <div>
            <SessionControls {...(onLeaving ? { onLeaving } : {})} />
          </div>
        </div>
      </div>
    );
  }

  const avisoBloqueo =
    bloqueado && esEquipo ? (
      <div className="flex items-center gap-2 border-b-2 border-ink bg-coral/30 px-3 py-1.5 sm:px-6">
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-[11px] font-semibold">
          {estado.activa
            ? `${estado.nombre} tiene el día sin activar`
            : `${estado.nombre} está suspendida`}{" "}
          — entras en modo auditoría
        </span>
        <a
          href="/equipo"
          onClick={() => salirDeSucursal()}
          className="shrink-0 rounded-lg border-2 border-ink bg-card px-2 py-1 text-[11px] font-semibold"
        >
          Volver al panel
        </a>
      </div>
    ) : null;

  if (avisoBloqueo && alertas.length === 0) return avisoBloqueo;

  if (!avisoBloqueo && alertas.length === 0) return null;

  return (
    <>
      {avisoBloqueo}
      <div className="space-y-1 border-b-2 border-ink bg-butter/50 px-3 py-2 sm:px-6">
        {alertas.map((a) => (
          <div key={a.id} className="flex items-start gap-2">
            {a.tipo === "regalo" ? <Gift className="mt-0.5 size-4 shrink-0" aria-hidden /> : null}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{a.titulo}</p>
              {a.mensaje && <p className="text-[11px] text-ink/60">{a.mensaje}</p>}
            </div>
            <button
              onClick={() => void cerrarAlerta(a.id)}
              aria-label="Cerrar aviso"
              className="shrink-0 rounded-lg border-2 border-ink bg-card p-1"
            >
              <X className="size-3" />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
