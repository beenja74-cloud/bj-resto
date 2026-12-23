/**
 * Resumen de errores para los paneles: agrupa la bitácora por sucursal, rol,
 * usuario, flujo y vista. Es lógica pura (sin red) para poder probarla.
 */
import { ROLE_LABEL } from "@/lib/access";
import { classifyError, currentView, type ErrorCategory } from "@/lib/error-engine";

export interface ErrorRowInput {
  id: number | string;
  createdAt: string;
  sucursal?: string | null;
  restaurante?: string | null;
  staffName?: string | null;
  staffRole?: string | null;
  action: string;
  level: string;
  message?: string | null;
  path?: string | null;
  meta?: Record<string, unknown> | null;
}

export type ErrorOrigin = "flujo" | "vista" | "aviso" | "red" | "navegador";

export interface ErrorItem extends ErrorRowInput {
  sucursalLabel: string;
  roleKey: string;
  roleLabel: string;
  userLabel: string;
  origin: ErrorOrigin;
  flowKey: string;
  flowLabel: string;
  view: string;
  category: ErrorCategory;
}

export interface Bucket {
  key: string;
  label: string;
  total: number;
  last: string;
  lastMessage: string | null;
  categories: Partial<Record<ErrorCategory, number>>;
}

export interface UserBucket extends Bucket {
  flows: Bucket[];
}

export interface RoleBucket extends Bucket {
  users: UserBucket[];
}

export interface SucursalBucket extends Bucket {
  roles: RoleBucket[];
}

export interface ErrorSummary {
  total: number;
  items: ErrorItem[];
  categories: Partial<Record<ErrorCategory, number>>;
  sucursales: SucursalBucket[];
  roles: RoleBucket[];
  flows: Bucket[];
  views: Bucket[];
  affectedUsers: number;
}

const CATEGORIES: ErrorCategory[] = [
  "sin_conexion",
  "permiso",
  "validacion",
  "conflicto",
  "servidor",
  "pantalla",
  "desconocido",
];

function str(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
}

function originOf(action: string, meta: Record<string, unknown>): ErrorOrigin {
  const m = str(meta["origen"]);
  if (m === "flujo" || m === "vista" || m === "aviso") return m;
  if (action.startsWith("flujo:")) return "flujo";
  if (action.startsWith("vista:") || action === "pantalla_caida") return "vista";
  if (action.startsWith("aviso:")) return "aviso";
  if (action.startsWith("fallido:")) return "red";
  return "navegador";
}

const ORIGIN_LABEL: Record<ErrorOrigin, string> = {
  flujo: "Flujo",
  vista: "Pantalla",
  aviso: "Aviso al usuario",
  red: "Pedido al servidor",
  navegador: "Navegador",
};

export function originLabel(origin: ErrorOrigin): string {
  return ORIGIN_LABEL[origin];
}

/** Convierte una fila de la bitácora en un error listo para agrupar. */
export function toErrorItem(row: ErrorRowInput): ErrorItem {
  const meta = (row.meta ?? {}) as Record<string, unknown>;
  const origin = originOf(row.action, meta);
  const pathOnly = (row.path ?? "").split("?")[0] ?? "";
  const view = str(meta["vista"]) ?? (pathOnly ? currentView(pathOnly.replace(/\/+$/, "")) : "—");
  const metaCat = str(meta["categoria"]) as ErrorCategory | null;
  const category: ErrorCategory =
    metaCat && CATEGORIES.includes(metaCat)
      ? metaCat
      : origin === "vista"
        ? "pantalla"
        : origin === "red" && /http_(401|403)/.test(row.action)
          ? "permiso"
          : origin === "red" && /http_5/.test(row.action)
            ? "servidor"
            : origin === "red" && row.action === "fallido:red"
              ? "sin_conexion"
              : classifyError({ message: row.message ?? "" });
  const roleKey = row.staffRole ?? "sin_rol";
  const flowKey =
    origin === "flujo"
      ? row.action.slice("flujo:".length)
      : origin === "vista"
        ? `pantalla:${view}`
        : origin === "aviso"
          ? `aviso:${view}`
          : row.action;
  return {
    ...row,
    meta,
    sucursalLabel:
      [row.restaurante, row.sucursal].filter(Boolean).join(" · ") ||
      (row.sucursal === undefined ? "Esta sucursal" : "Sin sucursal"),
    roleKey,
    roleLabel: (ROLE_LABEL as Record<string, string>)[roleKey] ?? (row.staffRole || "Sin turno"),
    userLabel: row.staffName || "Sin turno iniciado",
    origin,
    flowKey,
    flowLabel: `${ORIGIN_LABEL[origin]} · ${flowKey}${str(meta["paso"]) ? ` (${str(meta["paso"])})` : ""}`,
    view,
    category,
  };
}

function bump(map: Map<string, Bucket>, key: string, label: string, item: ErrorItem): Bucket {
  let b = map.get(key);
  if (!b) {
    b = {
      key,
      label,
      total: 0,
      last: item.createdAt,
      lastMessage: item.message ?? null,
      categories: {},
    };
    map.set(key, b);
  }
  b.total += 1;
  b.categories[item.category] = (b.categories[item.category] ?? 0) + 1;
  if (item.createdAt > b.last) {
    b.last = item.createdAt;
    b.lastMessage = item.message ?? null;
  }
  return b;
}

function sorted<T extends Bucket>(list: Iterable<T>): T[] {
  return [...list].sort((a, b) => b.total - a.total || (a.last < b.last ? 1 : -1));
}

function groupRoles(items: ErrorItem[]): RoleBucket[] {
  const roles = new Map<string, Bucket>();
  const users = new Map<string, Map<string, Bucket>>();
  const flows = new Map<string, Map<string, Bucket>>();
  for (const it of items) {
    bump(roles, it.roleKey, it.roleLabel, it);
    const uKey = `${it.roleKey}|${it.userLabel}`;
    if (!users.has(it.roleKey)) users.set(it.roleKey, new Map());
    bump(users.get(it.roleKey)!, uKey, it.userLabel, it);
    if (!flows.has(uKey)) flows.set(uKey, new Map());
    bump(flows.get(uKey)!, it.flowKey, it.flowLabel, it);
  }
  return sorted(roles.values()).map((r) => ({
    ...r,
    users: sorted(users.get(r.key)?.values() ?? []).map((u) => ({
      ...u,
      flows: sorted(flows.get(u.key)?.values() ?? []),
    })),
  }));
}

/** Agrupa la bitácora de errores por sucursal → rol → usuario → flujo. */
export function summarizeErrors(rows: ErrorRowInput[]): ErrorSummary {
  const items = rows.map(toErrorItem).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const categories: Partial<Record<ErrorCategory, number>> = {};
  const sucMap = new Map<string, Bucket>();
  const bySuc = new Map<string, ErrorItem[]>();
  const flowMap = new Map<string, Bucket>();
  const viewMap = new Map<string, Bucket>();
  const users = new Set<string>();
  for (const it of items) {
    categories[it.category] = (categories[it.category] ?? 0) + 1;
    bump(sucMap, it.sucursalLabel, it.sucursalLabel, it);
    if (!bySuc.has(it.sucursalLabel)) bySuc.set(it.sucursalLabel, []);
    bySuc.get(it.sucursalLabel)!.push(it);
    bump(flowMap, it.flowKey, it.flowLabel, it);
    bump(viewMap, it.view, it.view, it);
    if (it.staffName) users.add(`${it.sucursalLabel}|${it.staffName}`);
  }
  return {
    total: items.length,
    items,
    categories,
    sucursales: sorted(sucMap.values()).map((s) => ({
      ...s,
      roles: groupRoles(bySuc.get(s.key) ?? []),
    })),
    roles: groupRoles(items),
    flows: sorted(flowMap.values()),
    views: sorted(viewMap.values()),
    affectedUsers: users.size,
  };
}
