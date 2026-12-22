import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/pos/AppShell";
import { ConfigTab } from "@/components/pos/finanzas/ConfigTab";
import { CostosTab } from "@/components/pos/finanzas/CostosTab";
import { MargenesTab } from "@/components/pos/finanzas/MargenesTab";
import { ProductosTab } from "@/components/pos/finanzas/ProductosTab";
import { RangeBar } from "@/components/pos/finanzas/RangeBar";
// Recharts (~943 kB) sólo se descarga al abrir Resumen/Ventas; el resto de
// finanzas no paga ese costo en el primer paint (Fase 5 / deuda P2 bundle).
const ResumenTab = lazy(() =>
  import("@/components/pos/finanzas/ResumenTab").then((m) => ({ default: m.ResumenTab })),
);
const VentasTab = lazy(() =>
  import("@/components/pos/finanzas/VentasTab").then((m) => ({ default: m.VentasTab })),
);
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

        <Suspense
          fallback={
            <div className="rounded-2xl border-2 border-dashed border-ink/30 p-6 text-sm text-ink/60">
              Cargando gráficos…
            </div>
          }
        >
          {r.tab === "resumen" && <ResumenTab r={r} />}
          {r.tab === "ventas" && <VentasTab r={r} />}
        </Suspense>
        {r.tab === "productos" && <ProductosTab r={r} />}
        {r.tab === "margenes" && <MargenesTab r={r} />}
        {r.tab === "costos" && <CostosTab r={r} />}
        {r.tab === "config" && <ConfigTab />}
      </div>
    </AppShell>
  );
}
