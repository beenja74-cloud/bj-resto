import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Save } from "lucide-react";
import { BusyButton } from "@/components/pos/Loaders";
import { formatCLP } from "@/lib/pos-data";
import { useFinance } from "@/store/finance-store";
import { card, input } from "./styles";

export function ConfigTab() {
  const fin = useFinance();
  const [form, setForm] = useState(fin.settings);
  const [search, setSearch] = useState("");
  useEffect(() => setForm(fin.settings), [fin.settings]);

  const items = fin.menuCosts.filter((i) =>
    i.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className={card}>
        <p className="mb-2 text-sm font-semibold">Parámetros financieros</p>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["businessName", "Nombre del negocio", "text"],
              ["taxId", "RUT", "text"],
              ["vatRate", "IVA %", "number"],
              ["cardFee", "Comisión tarjeta %", "number"],
              ["transferFee", "Comisión transferencia %", "number"],
              ["tipShare", "% propina al equipo", "number"],
              ["dailyGoal", "Meta diaria $", "number"],
              ["monthlyGoal", "Meta mensual $", "number"],
              ["fixedMonthlyCost", "Costos fijos mensuales $", "number"],
              ["defaultFloat", "Fondo inicial de caja $ (vueltos)", "number"],
              ["receiptFooter", "Pie de boleta", "text"],
            ] as const
          ).map(([key, label, type]) => (
            <label key={key} className="text-[11px] font-semibold text-ink/60">
              {label}
              <input
                type={type}
                className={input}
                value={String(form[key] ?? "")}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    [key]: type === "number" ? Number(e.target.value) : e.target.value,
                  }))
                }
              />
            </label>
          ))}
        </div>
        <BusyButton
          busyLabel="Guardando…"
          onClick={async () => {
            try {
              await fin.saveSettings(form);
              toast.success("Parámetros guardados");
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "No se pudo guardar");
            }
          }}
          className="mt-3 w-full rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-semibold"
        >
          <Save className="mr-1 inline size-4" /> Guardar parámetros
        </BusyButton>
      </div>

      <div className={card}>
        <p className="mb-2 text-sm font-semibold">Costo por producto</p>
        <input
          className={input}
          placeholder="Buscar producto…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="mt-2 max-h-[420px] space-y-1 overflow-y-auto">
          {items.map((i) => (
            <CostRow key={i.id} item={i} />
          ))}
          {items.length === 0 && <p className="text-sm text-ink/50">Sin productos</p>}
        </div>
      </div>
    </div>
  );
}

function CostRow({ item }: { item: { id: string; name: string; price: number; cost: number } }) {
  const [value, setValue] = useState(String(item.cost));
  const saveCost = useFinance((s) => s.saveCost);
  const margen = item.price ? ((item.price - Number(value || 0)) / item.price) * 100 : 0;
  return (
    <div className="flex items-center gap-2 border-b border-ink/10 py-1 text-sm">
      <span className="flex-1 truncate font-semibold">{item.name}</span>
      <span className="text-[11px] text-ink/50">{formatCLP(item.price)}</span>
      <input
        className="w-24 rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-right text-sm font-semibold"
        inputMode="numeric"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={async () => {
          if (Number(value) === item.cost) return;
          try {
            await saveCost(item.id, Number(value || 0));
            toast.success(`Costo de ${item.name} actualizado`);
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "No se pudo guardar");
          }
        }}
      />
      <span
        className={`w-14 text-right text-[11px] ${margen < 40 ? "text-red-600" : "text-ink/50"}`}
      >
        {margen.toFixed(0)}%
      </span>
    </div>
  );
}
