import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import {
  fetchSolicitudes,
  responderSolicitud,
  type AutoservicioSolicitud,
} from "@/lib/autoservicio";
import { formatCLP } from "@/lib/pos-data";

/* ================================================================
 * Pedidos que hicieron los clientes desde su mesa y esperan el visto
 * bueno. Manda el admin; cocina puede aceptar igual y queda registrado
 * quién respondió.
 * ============================================================== */
export function SolicitudesAutoservicio({
  rol,
  quien,
  compacto = false,
}: {
  /** «admin» o «cocina»: queda guardado en el registro de la decisión. */
  rol: string;
  quien: string;
  compacto?: boolean;
}) {
  const [items, setItems] = useState<AutoservicioSolicitud[]>([]);
  const [ocupado, setOcupado] = useState("");

  const recargar = useCallback(async () => {
    setItems(await fetchSolicitudes());
  }, []);

  useEffect(() => {
    void recargar();
    const id = setInterval(() => void recargar(), 10000);
    return () => clearInterval(id);
  }, [recargar]);

  const responder = useCallback(
    async (s: AutoservicioSolicitud, aceptar: boolean) => {
      let motivo = "";
      if (!aceptar) {
        motivo = window.prompt("¿Por qué no se puede preparar? (lo ve el cliente)") ?? "";
      }
      setOcupado(s.lineId);
      const { error } = await responderSolicitud({
        lineIds: [s.lineId],
        aceptar,
        quien,
        rol,
        motivo,
      });
      setOcupado("");
      if (error) toast.error(error);
      else
        toast.success(
          aceptar ? "Pedido aceptado ✅ Ahora queda por cobrar 💳" : "Pedido rechazado",
        );
      await recargar();
    },
    [quien, rol, recargar],
  );

  /** Grupos por mesa para que se lea de un vistazo. */
  const mesas = [...new Set(items.map((i) => i.tableCode))];

  return (
    <div className={compacto ? "" : "rounded-2xl border-2 border-ink bg-card p-4"}>
      <div className="flex items-center gap-2">
        <h3 className="font-display text-base font-semibold">Pedidos de clientes por confirmar</h3>
        <span className="rounded-full border-2 border-ink bg-butter px-2 py-0.5 text-[11px] font-bold">
          {items.length}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-ink/55">No hay pedidos esperando respuesta.</p>
      ) : (
        mesas.map((code) => {
          const grupo = items.filter((i) => i.tableCode === code);
          const total = grupo.reduce((s, i) => s + i.unitPrice * i.qty, 0);
          return (
            <div key={code} className="mt-3 rounded-xl border-2 border-ink/25 bg-canvas p-3">
              <p className="font-display text-sm font-bold">
                {grupo[0]?.tableTag || `Mesa ${code}`}
                <span className="ml-2 text-xs font-normal text-ink/55">{formatCLP(total)}</span>
              </p>
              <ul className="mt-2 space-y-1.5">
                {grupo.map((s) => (
                  <li key={s.lineId} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1">
                      {s.name} <span className="text-ink/50">x{s.qty}</span>
                    </span>
                    <button
                      type="button"
                      disabled={ocupado === s.lineId}
                      onClick={() => void responder(s, true)}
                      className="rounded-lg border-2 border-ink bg-lime px-2.5 py-1 text-xs font-bold text-lime-foreground disabled:opacity-60"
                    >
                      Aceptar
                    </button>
                    <button
                      type="button"
                      disabled={ocupado === s.lineId}
                      onClick={() => void responder(s, false)}
                      className="rounded-lg border-2 border-ink bg-coral px-2.5 py-1 text-xs font-bold text-coral-foreground disabled:opacity-60"
                    >
                      Rechazar
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={async () => {
                  setOcupado(code);
                  const { error } = await responderSolicitud({
                    lineIds: grupo.map((g) => g.lineId),
                    aceptar: true,
                    quien,
                    rol,
                  });
                  setOcupado("");
                  if (error) toast.error(error);
                  else toast.success("Mesa aceptada ✅ Queda por cobrar 💳");
                  await recargar();
                }}
                disabled={ocupado === code}
                className="mt-2 w-full rounded-xl border-2 border-ink bg-ink py-1.5 text-xs font-bold text-canvas disabled:opacity-60"
              >
                Aceptar toda la mesa
              </button>
            </div>
          );
        })
      )}
    </div>
  );
}
