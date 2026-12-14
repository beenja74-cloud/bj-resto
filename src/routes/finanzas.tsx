import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/pos/AppShell";
import { ConfigTab } from "@/components/pos/finanzas/ConfigTab";
import { CostosTab } from "@/components/pos/finanzas/CostosTab";
import { MargenesTab } from "@/components/pos/finanzas/MargenesTab";
import { ProductosTab } from "@/components/pos/finanzas/ProductosTab";
import { RangeBar } from "@/components/pos/finanzas/RangeBar";
import { ResumenTab } from "@/components/pos/finanzas/ResumenTab";
import { VentasTab } from "@/components/pos/finanzas/VentasTab";
import { chip } from "@/components/pos/finanzas/styles";
import { FINANCE_TABS, useFinanceReport } from "@/hooks/pos/use-finance-report";

export const Route = createFileRoute("/finanzas")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Finanzas y rentabilidad · BJresto" },
      {
        name: "description",
        content:
          "Ventas netas, IVA, costo de mercadería, margen por producto, gastos por categoría, comisiones y utilidad real del restaurante.",
      },
      { property: "og:title", content: "Finanzas y rentabilidad · BJresto" },
      {
        property: "og:description",
        content: "Métricas financieras reales: margen, costos, gastos, metas y proyección del mes.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FinanzasPage,
});

function FinanzasPage() {
  const r = useFinanceReport();

  return (
    <AppShell title="Finanzas de la sucursal" view="finanzas_sucursal">
      <div className="space-y-4">
        {r.fin.needsMigration && (
          <div className="rounded-2xl border-2 border-ink bg-butter/50 p-3 text-sm font-semibold">
            Falta ejecutar <code>supabase/pos-finanzas.sql</code> en el SQL Editor: los costos,
            metas e impresoras se guardan ahí.
          </div>
        )}

        <RangeBar r={r} />

        <div className="flex flex-wrap gap-2">
          {FINANCE_TABS.map(([key, label]) => (
            <button
              key={key}
              onClick={() => r.setTab(key)}
              className={`${chip} ${r.tab === key ? "bg-ink text-canvas" : "bg-card"}`}
            >
              {label}
            </button>
          ))}
          {r.loading && <span className="text-[11px] text-ink/50">Actualizando…</span>}
        </div>

        {r.tab === "resumen" && <ResumenTab r={r} />}
        {r.tab === "ventas" && <VentasTab r={r} />}
        {r.tab === "productos" && <ProductosTab r={r} />}
        {r.tab === "margenes" && <MargenesTab r={r} />}
        {r.tab === "costos" && <CostosTab r={r} />}
        {r.tab === "config" && <ConfigTab />}
      </div>
    </AppShell>
  );
}
