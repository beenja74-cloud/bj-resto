/**
 * "Mesa en edición por el equipo X".
 *
 * Dos garzones pueden abrir la misma mesa desde tablets distintas. Con internet
 * cada uno guarda sus líneas y la mesa termina mezclada; sin internet los
 * cambios se encolan por separado y se reproducen en el orden en que llegan,
 * sin ver el estado real. Esto no bloquea a nadie por la fuerza (en un turno
 * eso sería peor), pero avisa a la vista: "la mesa 12 la está editando la
 * tablet de Ana desde hace 40 s".
 *
 * Cómo viaja el aviso:
 * - Entre pestañas del mismo equipo: BroadcastChannel (instantáneo, sin red).
 * - Entre equipos: tabla `table_locks` (supabase/pos-offline.sql), refrescada
 *   cada pocos segundos. Sin conexión el aviso vale sólo dentro del equipo,
 *   pero la marca local queda y se publica al reconectar.
 */

import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { deviceId, deviceName } from "@/lib/device";

export interface TableLock {
  tableId: string;
  deviceId: string;
  deviceName: string;
  staffName: string | null;
  at: number;
}

/** Un aviso caduca solo: si el equipo se apagó, nadie queda "editando". */
const TTL_MS = 90_000;
const BEAT_MS = 25_000;
const POLL_MS = 20_000;

let locks: TableLock[] = [];
const listeners = new Set<() => void>();
let channel: BroadcastChannel | null = null;
let beat: number | null = null;
let poll: number | null = null;
let mine: { tableId: string; staffName: string | null } | null = null;

function fresh(list: TableLock[]): TableLock[] {
  const cut = Date.now() - TTL_MS;
  return list.filter((l) => l.at >= cut);
}

function emit() {
  for (const l of listeners) l();
}

function merge(incoming: TableLock[]) {
  const map = new Map<string, TableLock>();
  for (const l of fresh([...locks, ...incoming])) {
    const key = `${l.tableId}:${l.deviceId}`;
    const prev = map.get(key);
    if (!prev || prev.at < l.at) map.set(key, l);
  }
  locks = [...map.values()];
  emit();
}

function drop(tableId: string, device: string) {
  locks = locks.filter((l) => !(l.tableId === tableId && l.deviceId === device));
  emit();
}

function ensureChannel() {
  if (channel || typeof window === "undefined" || !("BroadcastChannel" in window)) return;
  channel = new BroadcastChannel("orderly-table-locks");
  channel.onmessage = (ev) => {
    const msg = ev.data as { type: "claim" | "release"; lock: TableLock };
    if (!msg?.lock) return;
    if (msg.type === "release") drop(msg.lock.tableId, msg.lock.deviceId);
    else merge([msg.lock]);
  };
}

async function publish(lock: TableLock) {
  try {
    await supabase.from("table_locks").upsert(
      {
        table_id: lock.tableId,
        device_id: lock.deviceId,
        device_name: lock.deviceName,
        staff_name: lock.staffName,
        updated_at: new Date(lock.at).toISOString(),
      },
      { onConflict: "table_id,device_id" },
    );
  } catch {
    /* sin red el aviso vale dentro del equipo; se publica al reconectar */
  }
}

async function unpublish(tableId: string) {
  try {
    await supabase.from("table_locks").delete().eq("table_id", tableId).eq("device_id", deviceId());
  } catch {
    /* la marca caduca sola por tiempo */
  }
}

async function refresh() {
  try {
    const since = new Date(Date.now() - TTL_MS).toISOString();
    const res = await supabase
      .from("table_locks")
      .select("table_id, device_id, device_name, staff_name, updated_at")
      .gte("updated_at", since);
    if (res.error || !res.data) return;
    merge(
      res.data.map((r) => ({
        tableId: String(r.table_id),
        deviceId: String(r.device_id),
        deviceName: String(r.device_name ?? "Equipo"),
        staffName: (r.staff_name as string | null) ?? null,
        at: new Date(String(r.updated_at)).getTime(),
      })),
    );
  } catch {
    /* la tabla puede no existir todavía: el aviso local sigue funcionando */
  }
}

function currentLock(): TableLock | null {
  if (!mine) return null;
  return {
    tableId: mine.tableId,
    deviceId: deviceId(),
    deviceName: deviceName(),
    staffName: mine.staffName,
    at: Date.now(),
  };
}

/** Marca esta mesa como "en edición por este equipo". */
export function claimTable(tableId: string, staffName: string | null): () => void {
  if (typeof window === "undefined") return () => {};
  ensureChannel();
  mine = { tableId, staffName };
  const announce = () => {
    const lock = currentLock();
    if (!lock) return;
    merge([lock]);
    channel?.postMessage({ type: "claim", lock });
    void publish(lock);
  };
  announce();
  if (beat) window.clearInterval(beat);
  beat = window.setInterval(announce, BEAT_MS);
  if (!poll) {
    void refresh();
    poll = window.setInterval(() => void refresh(), POLL_MS);
  }
  return () => releaseTable(tableId);
}

export function releaseTable(tableId: string) {
  if (typeof window === "undefined") return;
  const lock = { ...(currentLock() ?? ({} as TableLock)), tableId, deviceId: deviceId() };
  mine = null;
  if (beat) {
    window.clearInterval(beat);
    beat = null;
  }
  if (poll) {
    window.clearInterval(poll);
    poll = null;
  }
  drop(tableId, deviceId());
  channel?.postMessage({ type: "release", lock });
  void unpublish(tableId);
}

export function subscribeLocks(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getLocks(): TableLock[] {
  return locks;
}

/** Avisos de OTROS equipos sobre esta mesa (el propio no molesta). */
export function foreignLocks(tableId: string): TableLock[] {
  return fresh(locks).filter((l) => l.tableId === tableId && l.deviceId !== deviceId());
}

/** Hook de lectura: devuelve el aviso ajeno más reciente de la mesa. */
export function useTableLock(tableId: string): TableLock | null {
  const all = useSyncExternalStore(subscribeLocks, getLocks, () => [] as TableLock[]);
  const others = all.filter(
    (l) => l.tableId === tableId && l.deviceId !== deviceId() && l.at >= Date.now() - TTL_MS,
  );
  return others.sort((a, b) => b.at - a.at)[0] ?? null;
}
