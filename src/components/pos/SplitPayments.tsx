import { useMemo, useState } from "react";
import { METHOD_LABEL, PAY_METHODS, type PayMethod } from "@/lib/billing";
import {
  allGroupsPaid,
  groupSubtotals,
  groupTotals,
  newGroup,
  normalizeAssignments,
  paidGroupIds,
  paidTotal,
  setGroupCount,
  splitEvenly,
  syncPaidAmounts,
  unassignedSubtotal,
  type SplitLine,
  type SplitState,
} from "@/lib/split-bill";

export interface SplitDisplayLine extends SplitLine {
  name: string;
  seat?: number | null;
  note?: string | null;
}

interface Props {
  lines: SplitDisplayLine[];
  subtotal: number;
  total: number;
  formatMoney: (n: number) => string;
  state: SplitState;
  onChange: (next: SplitState) => void;
  /** Marca la sub-cuenta como cobrada (queda pendiente el cierre de mesa). */
  onPrintGroup: (groupName: string, amount: number, lines: SplitDisplayLine[]) => void;
  disabled?: boolean;
}

const chip = "rounded-lg border-2 border-ink px-2 py-1 text-[11px] font-semibold transition-colors";

export function SplitPayments({
  lines,
  subtotal,
  total,
  formatMoney,
  state,
  onChange,
  onPrintGroup,
  disabled,
}: Props) {
  const groupIds = state.groups.map((g) => g.id);
  const assignments = useMemo(
    () => normalizeAssignments(lines, state.assignments, groupIds),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lines, state.assignments, groupIds.join(",")],
  );
  const subs = groupSubtotals(lines, assignments, state.groups);
  const totals = groupTotals(lines, assignments, state.groups, subtotal, total);
  // Los cobros ya hechos siguen al total vigente: nada queda "congelado".
  const groups = syncPaidAmounts(state.groups, totals);
  const locked = paidGroupIds(groups);
  const sinAsignar = unassignedSubtotal(lines, assignments);
  const cobrado = paidTotal(groups);
  const falta = Math.max(0, total - cobrado);
  const listo = allGroupsPaid(groups, totals);

  const [activeId, setActiveId] = useState<string>(groups[0]?.id ?? "");
  const active = groups.find((g) => g.id === activeId) ?? groups[0] ?? null;
  const activeLocked = active ? locked.has(active.id) : true;

  function patch(next: Partial<SplitState>) {
    onChange({ ...state, groups, assignments, ...next });
  }

  /** Una unidad de un comensal ya cobrado no se puede mover. */
  const unitLocked = (gid: string) => Boolean(gid) && locked.has(gid);

  function assignUnit(lineId: string, index: number, groupId: string) {
    const current = assignments[lineId]?.[index] ?? "";
    if (unitLocked(current) || locked.has(groupId)) return;
    const next = { ...assignments, [lineId]: [...(assignments[lineId] ?? [])] };
    const arr = next[lineId]!;
    arr[index] = current === groupId ? "" : groupId;
    patch({ assignments: next });
  }

  function assignWholeLine(lineId: string, groupId: string) {
    if (locked.has(groupId)) return;
    // Sólo se mueven las unidades libres o de comensales sin cobrar.
    const arr = (assignments[lineId] ?? []).map((g) => (unitLocked(g) ? g : groupId));
    patch({ assignments: { ...assignments, [lineId]: arr } });
  }

  function groupLines(groupId: string): SplitDisplayLine[] {
    return lines
      .map((l) => {
        const units = (assignments[l.id] ?? []).filter((g) => g === groupId).length;
        if (!units) return null;
        return {
          ...l,
          qty: units,
          total: Math.round((l.total / Math.max(1, l.qty)) * units),
        } as SplitDisplayLine;
      })
      .filter((l): l is SplitDisplayLine => l !== null);
  }

  const palette = ["bg-lime", "bg-butter", "bg-coral", "bg-card", "bg-lime/60", "bg-butter/60"];
  const colorOf = (gid: string) => {
    const i = groupIds.indexOf(gid);
    return palette[i % palette.length] ?? "bg-card";
  };
  const shortName = (gid: string) =>
    groups
      .find((g) => g.id === gid)
      ?.name.trim()
      .slice(0, 12) ?? "";

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
            Pago segmentado por comensales
          </p>
          <p className="text-[11px] text-ink/55">
            Elige un comensal y toca lo que consumió. El total de la mesa se mantiene.
          </p>
        </div>
        <button
          onClick={() => patch({ enabled: !state.enabled })}
          className={`${chip} shrink-0 ${state.enabled ? "bg-ink text-canvas" : "bg-canvas"}`}
        >
          {state.enabled ? "Activado" : "Activar"}
        </button>
      </div>

      {state.enabled && (
        <>
          <div className="space-y-2 rounded-xl border-2 border-ink bg-canvas p-2">
            {/* Cuántas boletas: 2, 3, 4… */}
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                Boletas
              </span>
              {[2, 3, 4, 5, 6].map((n) => (
                <button
                  key={n}
                  onClick={() => {
                    const next = setGroupCount(groups, assignments, n);
                    onChange({ ...state, groups: next.groups, assignments: next.assignments });
                    if (!next.groups.some((g) => g.id === activeId))
                      setActiveId(next.groups[0]?.id ?? "");
                  }}
                  className={`${chip} ${groups.length === n ? "bg-ink text-canvas" : "bg-canvas"}`}
                >
                  {n}
                </button>
              ))}
              <button
                onClick={() => patch({ assignments: splitEvenly(lines, assignments, groups) })}
                className={`${chip} border-dashed bg-canvas`}
              >
                Partes iguales
              </button>
            </div>

            {/* Comensales: pestañas */}

            <div className="flex flex-wrap gap-1">
              {groups.map((g) => (
                <button
                  key={g.id}
                  onClick={() => setActiveId(g.id)}
                  className={`${chip} ${colorOf(g.id)} ${
                    g.id === active?.id ? "ring-2 ring-ink ring-offset-1" : "opacity-80"
                  }`}
                >
                  {g.paid ? "✓ " : ""}
                  {g.name} · {formatMoney(totals[g.id] ?? 0)}
                </button>
              ))}
              <button
                onClick={() => {
                  const g = newGroup(groups.length + 1);
                  patch({ groups: [...groups, g] });
                  setActiveId(g.id);
                }}
                className={`${chip} border-dashed bg-canvas`}
              >
                + Comensal
              </button>
            </div>

            {/* Comensal activo: nombre, cobro, precuenta */}
            {active && (
              <div className={`rounded-xl border-2 border-ink p-2 ${colorOf(active.id)}`}>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  <input
                    value={active.name}
                    onChange={(e) =>
                      patch({
                        groups: groups.map((x) =>
                          x.id === active.id ? { ...x, name: e.target.value } : x,
                        ),
                      })
                    }
                    className="w-full min-w-0 rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-xs font-bold outline-none"
                  />
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="font-display text-sm font-bold">
                      {formatMoney(totals[active.id] ?? 0)}
                    </span>
                    {groups.length > 1 && !active.paid && (
                      <button
                        onClick={() => {
                          const next = { ...assignments };
                          for (const k of Object.keys(next))
                            next[k] = (next[k] ?? []).map((x) => (x === active.id ? "" : x));
                          const rest = groups.filter((x) => x.id !== active.id);
                          onChange({ ...state, assignments: next, groups: rest });
                          setActiveId(rest[0]?.id ?? "");
                        }}
                        className="rounded-lg border-2 border-ink bg-canvas px-1.5 text-xs font-bold"
                        aria-label={`Quitar ${active.name}`}
                      >
                        ×
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-1 text-[10px] text-ink/60">
                  Consumo {formatMoney(subs[active.id] ?? 0)}
                  {active.paid
                    ? ` · cobrado ${formatMoney(active.paid.amount)} con ${METHOD_LABEL[active.paid.method]} · su consumo queda fijo`
                    : " · incluye su parte de propina y descuento"}
                </p>

                {!active.paid ? (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {PAY_METHODS.map((m) => (
                      <button
                        key={m}
                        disabled={disabled || (totals[active.id] ?? 0) <= 0}
                        onClick={() =>
                          patch({
                            groups: groups.map((x) =>
                              x.id === active.id
                                ? {
                                    ...x,
                                    paid: {
                                      method: m as PayMethod,
                                      amount: totals[active.id] ?? 0,
                                    },
                                  }
                                : x,
                            ),
                          })
                        }
                        className={`${chip} bg-canvas disabled:opacity-40`}
                      >
                        Cobrar {METHOD_LABEL[m]}
                      </button>
                    ))}
                    <button
                      disabled={(totals[active.id] ?? 0) <= 0}
                      onClick={() =>
                        onPrintGroup(active.name, totals[active.id] ?? 0, groupLines(active.id))
                      }
                      className={`${chip} bg-canvas disabled:opacity-40`}
                    >
                      Precuenta
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() =>
                      patch({
                        groups: groups.map((x) => (x.id === active.id ? { ...x, paid: null } : x)),
                      })
                    }
                    className={`${chip} mt-1.5 bg-canvas`}
                  >
                    Deshacer cobro
                  </button>
                )}
              </div>
            )}

            {/* Reparto: toca la unidad para dársela al comensal activo */}
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
              {activeLocked
                ? `${active?.name ?? "Este comensal"} ya está cobrado · elige otro para repartir`
                : `Toca lo que consumió ${active?.name ?? "el comensal"}`}
            </p>
            {lines.map((l) => (
              <div key={l.id} className="border-b border-ink/10 pb-1.5 last:border-0">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                  <p className="min-w-0 text-xs font-semibold">
                    {l.qty}× {l.name}
                    {l.note ? (
                      <span className="block text-[10px] text-ink/50">{l.note}</span>
                    ) : null}
                  </p>
                  <span className="shrink-0 font-display text-xs font-bold">
                    {formatMoney(l.total)}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {(assignments[l.id] ?? []).map((gid, idx) => (
                    <button
                      key={`${l.id}-${idx}`}
                      disabled={!active || activeLocked || unitLocked(gid)}
                      title={
                        unitLocked(gid) ? "Ya cobrado: deshaz el cobro para moverla" : undefined
                      }
                      onClick={() => active && assignUnit(l.id, idx, active.id)}
                      className={`${chip} ${
                        gid ? colorOf(gid) : "border-dashed bg-card text-ink/55"
                      } ${unitLocked(gid) ? "opacity-60" : ""} disabled:cursor-not-allowed`}
                    >
                      {unitLocked(gid) ? "🔒 " : ""}u{idx + 1} · {gid ? shortName(gid) : "libre"}
                    </button>
                  ))}
                  {l.qty > 1 && active && !activeLocked && (
                    <button
                      onClick={() => assignWholeLine(l.id, active.id)}
                      className={`${chip} border-dashed bg-card`}
                    >
                      Todo a {active.name}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {lines.length === 0 && <p className="text-xs text-ink/50">Sin consumo que repartir.</p>}
          </div>

          {/* Resumen */}
          <div className="rounded-xl border-2 border-ink bg-card p-2 text-xs font-semibold">
            <div className="flex justify-between">
              <span>Total mesa</span>
              <span className="font-display">{formatMoney(total)}</span>
            </div>
            <div className="flex justify-between">
              <span>Cobrado en sub-cuentas</span>
              <span className="font-display">{formatMoney(cobrado)}</span>
            </div>
            <div className="flex justify-between">
              <span>Falta por cobrar</span>
              <span className="font-display">{formatMoney(falta)}</span>
            </div>
            {sinAsignar > 0 && (
              <p className="mt-1 rounded-lg border-2 border-ink bg-coral/25 px-2 py-1 text-[11px]">
                Quedan {formatMoney(sinAsignar)} de consumo sin asignar a nadie.
              </p>
            )}
            {listo && sinAsignar === 0 && falta === 0 && (
              <p className="mt-1 rounded-lg border-2 border-ink bg-lime/40 px-2 py-1 text-[11px]">
                Todas las sub-cuentas están cobradas: cierra la mesa con el botón de abajo.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
