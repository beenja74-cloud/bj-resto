import { useState } from "react";
import { formatCLP } from "@/lib/pos-data";
import { pct } from "@/lib/finance";
import { card, chip } from "./styles";
import type { FinanceReport } from "@/hooks/pos/use-finance-report";

type Foco = "mesa" | "garzon";

/**
 * Compara el costo de lo vendido contra su precio de venta, agrupado por mesa
 * o por garzón. Los datos salen del detalle congelado en cada boleta, así que
 * también funciona para días anteriores.
 */
export function MargenesTab({ r }: { r: FinanceReport }) {
  const [foco, setFoco] = useState<Foco>("mesa");
  const rows = foco === "mesa" ? r.margenesMesa : r.margenesGarzon;
  const sinCosto = r.productos.filter((p) => p.sinCosto > 0);

  return (
    <div className="space-y-4">
      <div className={card}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">
            Costo vs. precio de venta{" "}
            <span className="text-[11px] font-normal text-ink/50">
              (venta con IVA incluido, propina excluida)
            </span>
          </p>
          <div className="flex gap-2">
            {(
              [
                ["mesa", "Por mesa"],
                ["garzon", "Por garzón"],
              ] as [Foco, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFoco(key)}
                className={`${chip} ${foco === key ? "bg-ink text-canvas" : "bg-card"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] uppercase text-ink/50">
              <tr>
                <th className="py-1">{foco === "mesa" ? "Mesa" : "Garzón"}</th>
                <th>Cobros</th>
                <th>Unid.</th>
                <th>Venta</th>
                <th>Costo</th>
                <th>Margen</th>
                <th>Margen %</th>
                <th>Lo que más pesa</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="border-t border-ink/10 align-top">
                  <td className="py-1.5 font-semibold">{row.label}</td>
                  <td>{row.cobros}</td>
                  <td>{row.unidades}</td>
                  <td>{formatCLP(row.venta)}</td>
                  <td>{formatCLP(row.costo)}</td>
                  <td>{formatCLP(row.margen)}</td>
                  <td className={row.margenPct < 40 ? "text-red-600" : ""}>{pct(row.margenPct)}</td>
                  <td className="text-[11px] text-ink/60">
                    {row.top.map((t) => `${t.name} (${formatCLP(t.margen)})`).join(" · ") || "—"}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-3 text-center text-ink/50">
                    Sin cobros con detalle de productos en el periodo
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className={card}>
        <p className="mb-2 text-sm font-semibold">
          Producto por producto: precio, costo y lo que queda
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] uppercase text-ink/50">
              <tr>
                <th className="py-1">Producto</th>
                <th>Unid.</th>
                <th>Precio unit.</th>
                <th>Costo unit.</th>
                <th>Margen unit.</th>
                <th>Margen %</th>
                <th>Margen total</th>
              </tr>
            </thead>
            <tbody>
              {r.productos.map((p) => (
                <tr key={p.name} className="border-t border-ink/10">
                  <td className="py-1.5 font-semibold">{p.name}</td>
                  <td>{p.unidades}</td>
                  <td>{formatCLP(p.precioUnit)}</td>
                  <td>{formatCLP(p.costoUnit)}</td>
                  <td>{formatCLP(p.precioUnit - p.costoUnit)}</td>
                  <td className={p.margenPct < 40 ? "text-red-600" : ""}>{pct(p.margenPct)}</td>
                  <td>{formatCLP(p.margen)}</td>
                </tr>
              ))}
              {r.productos.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-3 text-center text-ink/50">
                    Sin ventas con detalle de productos en el periodo
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {sinCosto.length > 0 && (
          <p className="mt-2 text-[11px] text-ink/60">
            Sin costo cargado (su margen aparece más alto de lo real):{" "}
            {sinCosto.map((p) => p.name).join(", ")}. Cárgalo en Parámetros.
          </p>
        )}
      </div>
    </div>
  );
}
