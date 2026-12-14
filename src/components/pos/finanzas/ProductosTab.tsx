import { formatCLP } from "@/lib/pos-data";
import { pct } from "@/lib/finance";
import { card } from "./styles";
import type { FinanceReport } from "@/hooks/pos/use-finance-report";

export function ProductosTab({ r }: { r: FinanceReport }) {
  const { productos } = r;
  return (
    <div className={card}>
      <p className="mb-2 text-sm font-semibold">
        Rentabilidad por producto{" "}
        <span className="text-[11px] font-normal text-ink/50">
          (el costo sale del campo “costo” de cada producto en Parámetros)
        </span>
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-[11px] uppercase text-ink/50">
            <tr>
              <th className="py-1">Producto</th>
              <th>Unid.</th>
              <th>Venta</th>
              <th>Costo</th>
              <th>Margen</th>
              <th>Margen %</th>
              <th>Participación</th>
            </tr>
          </thead>
          <tbody>
            {productos.map((p) => (
              <tr key={p.name} className="border-t border-ink/10">
                <td className="py-1.5 font-semibold">{p.name}</td>
                <td>{p.unidades}</td>
                <td>{formatCLP(p.venta)}</td>
                <td>{formatCLP(p.costo)}</td>
                <td>{formatCLP(p.margen)}</td>
                <td className={p.margenPct < 40 ? "text-red-600" : ""}>{pct(p.margenPct)}</td>
                <td>{pct(p.participacion)}</td>
              </tr>
            ))}
            {productos.length === 0 && (
              <tr>
                <td colSpan={7} className="py-3 text-center text-ink/50">
                  Sin ventas con detalle de productos en el periodo
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
