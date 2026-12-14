import { useCallback, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";

import {
  confirmarCobroGarzon,
  fetchPorCobrar,
  type AutoservicioPorCobrar as Mesa,
} from "@/lib/autoservicio";
import { formatCLP } from "@/lib/pos-data";
import { useAuth } from "@/lib/auth-context";

/* ================================================================
 * Aviso para el garzón y la caja: mesas de autoservicio que el local ya
 * aceptó y están esperando el cobro. El pedido NO entra a cocina hasta
 * que alguien confirma acá que la mesa ya pagó.
 * ============================================================== */

type Metodo = "efectivo" | "tarjeta" | "transferencia";

const METODOS: { key: Metodo; label: string }[] = [
  { key: "efectivo", label: "Efectivo" },
  { key: "tarjeta", label: "Tarjeta" },
  { key: "transferencia", label: "Transferencia" },
];

export function AutoservicioPorCobrar({ titulo = "Pedidos por cobrar" }: { titulo?: string }) {
  const [mesas, setMesas] = useState<Mesa[]>([]);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [metodo, setMetodo] = useState<Metodo>("efectivo");
  const [busy, setBusy] = useState<string | null>(null);
  const { session } = useAuth();

  const recargar = useCallback(async () => {
    setMesas(await fetchPorCobrar());
  }, []);

  useEffect(() => {
    void recargar();
    const id = setInterval(() => {
      if (!document.hidden) void recargar();
    }, 10000);
    return () => clearInterval(id);
  }, [recargar]);

  async function confirmar(m: Mesa) {
    setBusy(m.orderId);
    try {
      const r = await confirmarCobroGarzon(m.tableCode, session?.name ?? "", metodo);
      if (r.error) {
        toast.error(r.error);
        return;
      }
      toast.success(`Cobro confirmado · ${m.tableTag}: el pedido pasó a cocina`);
      setAbierta(null);
      await recargar();
    } finally {
      setBusy(null);
    }
  }

  if (mesas.length === 0) return null;

  return (
    <section className="mb-4 rounded-2xl border-2 border-ink bg-butter/60 p-4">
      <h3 className="font-display text-base font-bold">
        💳 {titulo} <span className="text-sm font-semibold">({mesas.length})</span>
      </h3>
      <p className="mt-1 text-xs text-ink/65">
        El cliente pidió desde su teléfono y el local aceptó el pedido, pero{" "}
        <strong>todavía no está pagado</strong>. Ve a la mesa, cobra y confirma acá: recién con esa
        confirmación la cocina empieza a preparar.
      </p>
      <ul className="mt-3 space-y-2">
        {mesas.map((m) => (
          <li
            key={m.orderId}
            className="rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm"
            aria-label={`Mesa ${m.tableTag} por cobrar`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1">
                <span className="font-display text-base font-bold">{m.tableTag}</span>
                <span className="ml-2 text-xs text-ink/55">
                  Mesa {m.tableCode} · {m.lineas} plato(s) · sin pagar
                </span>
              </span>
              <span className="font-display font-bold">{formatCLP(m.total)}</span>
              <button
                type="button"
                className="rounded-xl border-2 border-ink bg-lime px-3 py-1.5 text-xs font-bold text-lime-foreground"
                onClick={() => setAbierta(abierta === m.orderId ? null : m.orderId)}
              >
                {abierta === m.orderId ? "Cerrar" : "Ya cobré esta mesa"}
              </button>
              <Link
                to="/caja"
                search={{ mesa: undefined }}
                className="rounded-xl border-2 border-ink bg-card px-3 py-1.5 text-xs font-bold"
              >
                Cobrar en caja
              </Link>
            </div>

            {abierta === m.orderId && (
              <div className="mt-2 space-y-2 rounded-xl border-2 border-ink/15 bg-canvas p-2">
                <p className="text-[11px] font-semibold text-ink/70">¿Cómo pagó la mesa?</p>
                <div className="flex flex-wrap gap-1.5">
                  {METODOS.map((op) => (
                    <button
                      key={op.key}
                      type="button"
                      onClick={() => setMetodo(op.key)}
                      className={`rounded-lg border-2 border-ink px-2.5 py-1 text-[11px] font-semibold ${
                        metodo === op.key ? "bg-lime text-lime-foreground" : "bg-card"
                      }`}
                    >
                      {op.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={busy === m.orderId}
                  onClick={() => void confirmar(m)}
                  className="w-full rounded-xl border-2 border-ink bg-lime px-3 py-2 text-xs font-bold text-lime-foreground disabled:opacity-60"
                >
                  {busy === m.orderId
                    ? "Confirmando…"
                    : `Confirmar cobro de ${formatCLP(m.total)} y mandar a cocina`}
                </button>
                <p className="text-[10px] text-ink/55">
                  Queda registrado con tu nombre{session?.name ? ` (${session.name})` : ""}.
                </p>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
