/* ============================================================
 * Pagos segmentados por comensal.
 *
 * Una mesa grande se reparte en "sub-cuentas": cada comensal (o grupo de
 * comensales) se lleva las unidades que consumió. Los montos siempre se
 * derivan del total real de la mesa, así la suma de las sub-cuentas es
 * exactamente igual al total: nunca se pierde ni se inventa plata.
 * ========================================================== */

import type { PayMethod } from "./billing";

export interface SplitGroup {
  id: string;
  name: string;
  /** Cobro ya realizado a esta sub-cuenta (queda pendiente de cierre). */
  paid: { method: PayMethod; amount: number } | null;
}

/** Por línea del pedido, a qué sub-cuenta va cada unidad ("" = sin asignar). */
export type SplitAssignments = Record<string, string[]>;

export interface SplitState {
  enabled: boolean;
  groups: SplitGroup[];
  assignments: SplitAssignments;
}

export interface SplitLine {
  id: string;
  qty: number;
  /** Total de la línea (incluye modificadores). */
  total: number;
}

export function newGroup(index: number): SplitGroup {
  return {
    id: `g-${Math.random().toString(36).slice(2, 8)}`,
    name: `Comensal ${index}`,
    paid: null,
  };
}

export function emptySplit(): SplitState {
  return { enabled: false, groups: [newGroup(1), newGroup(2)], assignments: {} };
}

/** Asignaciones normalizadas al largo actual de cada línea. */
export function normalizeAssignments(
  lines: SplitLine[],
  assignments: SplitAssignments,
  groupIds: string[],
): SplitAssignments {
  const valid = new Set(groupIds);
  const next: SplitAssignments = {};
  for (const l of lines) {
    const prev = assignments[l.id] ?? [];
    next[l.id] = Array.from({ length: Math.max(0, Math.floor(l.qty)) }, (_, i) => {
      const g = prev[i] ?? "";
      return valid.has(g) ? g : "";
    });
  }
  return next;
}

export function unitPriceOf(line: SplitLine): number {
  return line.qty > 0 ? line.total / line.qty : 0;
}

/** Consumo (subtotal) asignado a cada sub-cuenta. */
export function groupSubtotals(
  lines: SplitLine[],
  assignments: SplitAssignments,
  groups: SplitGroup[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const g of groups) out[g.id] = 0;
  for (const l of lines) {
    const unit = unitPriceOf(l);
    for (const gid of assignments[l.id] ?? []) {
      if (gid && gid in out) out[gid] = (out[gid] ?? 0) + unit;
    }
  }
  for (const k of Object.keys(out)) out[k] = Math.round(out[k] ?? 0);
  return out;
}

/** Consumo todavía sin repartir entre las sub-cuentas. */
export function unassignedSubtotal(lines: SplitLine[], assignments: SplitAssignments): number {
  let sum = 0;
  for (const l of lines) {
    const unit = unitPriceOf(l);
    for (const gid of assignments[l.id] ?? []) if (!gid) sum += unit;
  }
  return Math.round(sum);
}

/**
 * Monto a cobrar por sub-cuenta: el consumo propio más su parte proporcional
 * de descuento y propina. El redondeo sobrante se ajusta en la sub-cuenta más
 * grande para que la suma calce con el total exacto de la mesa.
 */
export function groupTotals(
  lines: SplitLine[],
  assignments: SplitAssignments,
  groups: SplitGroup[],
  subtotal: number,
  total: number,
): Record<string, number> {
  const subs = groupSubtotals(lines, assignments, groups);
  const base = subtotal > 0 ? subtotal : 0;
  const out: Record<string, number> = {};
  for (const g of groups) {
    out[g.id] = base > 0 ? Math.round(((subs[g.id] ?? 0) * total) / base) : 0;
  }
  const assigned = Object.values(subs).reduce((s, n) => s + n, 0);
  // Sólo se cuadra al peso cuando todo el consumo está repartido.
  if (base > 0 && Math.abs(assigned - base) <= 1 && groups.length > 0) {
    const sum = Object.values(out).reduce((s, n) => s + n, 0);
    const diff = total - sum;
    if (diff !== 0) {
      const biggest = [...groups].sort((a, b) => (out[b.id] ?? 0) - (out[a.id] ?? 0))[0];
      if (biggest) out[biggest.id] = (out[biggest.id] ?? 0) + diff;
    }
  }
  return out;
}

export function allGroupsPaid(groups: SplitGroup[], totals: Record<string, number>): boolean {
  const active = groups.filter((g) => (totals[g.id] ?? 0) > 0);
  return active.length > 0 && active.every((g) => g.paid !== null);
}

export function paidTotal(groups: SplitGroup[]): number {
  return groups.reduce((s, g) => s + (g.paid?.amount ?? 0), 0);
}

/**
 * Mantiene el monto cobrado de cada sub-cuenta igual a su total vigente.
 *
 * El total de un comensal depende de propina, descuento y del consumo de la
 * mesa (la cocina puede seguir agregando líneas). Si el cobro guardara un
 * monto fijo, cualquier cambio posterior dejaría "Falta por cobrar" y el
 * cierre de mesa descuadrados. Devuelve el mismo arreglo si nada cambió.
 */
export function syncPaidAmounts(
  groups: SplitGroup[],
  totals: Record<string, number>,
): SplitGroup[] {
  let changed = false;
  const next = groups.map((g) => {
    if (!g.paid) return g;
    const live = totals[g.id] ?? 0;
    if (g.paid.amount === live) return g;
    changed = true;
    return { ...g, paid: { ...g.paid, amount: live } };
  });
  return changed ? next : groups;
}

/** Sub-cuentas ya cobradas: sus unidades no se pueden mover. */
export function paidGroupIds(groups: SplitGroup[]): Set<string> {
  return new Set(groups.filter((g) => g.paid !== null).map((g) => g.id));
}

/* ------------------------------------------------ persistencia local */

import { tenantKey } from "@/lib/tenant-storage";

const KEY = (tableId: string) => tenantKey(`pos-split:${tableId}`);

export function loadSplit(tableId: string): SplitState | null {
  if (typeof window === "undefined" || !tableId) return null;
  try {
    const raw = window.localStorage.getItem(KEY(tableId));
    return raw ? (JSON.parse(raw) as SplitState) : null;
  } catch {
    return null;
  }
}

export function saveSplit(tableId: string, state: SplitState) {
  if (typeof window === "undefined" || !tableId) return;
  try {
    window.localStorage.setItem(KEY(tableId), JSON.stringify(state));
  } catch {
    /* almacenamiento lleno o bloqueado: el reparto sigue en memoria */
  }
}

export function clearSplit(tableId: string) {
  if (typeof window === "undefined" || !tableId) return;
  try {
    window.localStorage.removeItem(KEY(tableId));
  } catch {
    /* ignorado */
  }
}

/* ------------------------------------------- cantidad de boletas */

/**
 * Ajusta la cantidad de sub-cuentas (boletas) a `count`, entre 2 y 6.
 * Nunca elimina una sub-cuenta ya cobrada; al quitar, libera sus unidades.
 */
export function setGroupCount(
  groups: SplitGroup[],
  assignments: SplitAssignments,
  count: number,
): { groups: SplitGroup[]; assignments: SplitAssignments } {
  const target = Math.max(2, Math.min(6, Math.floor(count)));
  let next = [...groups];
  while (next.length < target) next.push(newGroup(next.length + 1));
  const removed: string[] = [];
  while (next.length > target) {
    const idx = [...next].reverse().findIndex((g) => g.paid === null);
    if (idx === -1) break; // todas las sobrantes están cobradas
    const realIdx = next.length - 1 - idx;
    removed.push(next[realIdx]!.id);
    next = next.filter((_, i) => i !== realIdx);
  }
  if (!removed.length) return { groups: next, assignments };
  const gone = new Set(removed);
  const cleaned: SplitAssignments = {};
  for (const [lineId, arr] of Object.entries(assignments)) {
    cleaned[lineId] = arr.map((g) => (gone.has(g) ? "" : g));
  }
  return { groups: next, assignments: cleaned };
}

/**
 * Reparte en partes iguales las unidades libres entre las sub-cuentas
 * que aún no están cobradas (round-robin, sin tocar lo ya cobrado).
 */
export function splitEvenly(
  lines: SplitLine[],
  assignments: SplitAssignments,
  groups: SplitGroup[],
): SplitAssignments {
  const open = groups.filter((g) => g.paid === null).map((g) => g.id);
  if (!open.length) return assignments;
  const locked = paidGroupIds(groups);
  const next: SplitAssignments = {};
  let i = 0;
  for (const l of lines) {
    const arr = [...(assignments[l.id] ?? [])];
    for (let u = 0; u < arr.length; u++) {
      if (arr[u] && locked.has(arr[u]!)) continue;
      arr[u] = open[i % open.length]!;
      i++;
    }
    next[l.id] = arr;
  }
  return next;
}
