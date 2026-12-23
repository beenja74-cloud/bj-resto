import { useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight } from "lucide-react";
import { ERROR_CATEGORY_LABEL, viewLabel, type ErrorCategory } from "@/lib/error-engine";
import {
  originLabel,
  summarizeErrors,
  type Bucket,
  type ErrorRowInput,
  type RoleBucket,
} from "@/lib/error-summary";
import { logDateTime } from "@/lib/logs";

const card = "min-w-0 rounded-2xl border-2 border-ink bg-card p-4";
const chip = "rounded-lg border-2 border-ink px-2.5 py-1 text-[11px] font-semibold";

const CATEGORY_TONE: Record<ErrorCategory, string> = {
  sin_conexion: "bg-butter/60",
  permiso: "bg-sky/40",
  validacion: "bg-lime/40",
  conflicto: "bg-butter/80",
  servidor: "bg-coral/40",
  pantalla: "bg-coral/60",
  desconocido: "bg-ink/10",
};

function CategoryChips({ categories }: { categories: Bucket["categories"] }) {
  return (
    <span className="flex flex-wrap gap-1">
      {(Object.entries(categories) as [ErrorCategory, number][])
        .sort((a, b) => b[1] - a[1])
        .map(([c, n]) => (
          <span key={c} className={`${chip} px-1.5 py-0 ${CATEGORY_TONE[c]}`}>
            {ERROR_CATEGORY_LABEL[c]} {n}
          </span>
        ))}
    </span>
  );
}

function RoleTree({ roles }: { roles: RoleBucket[] }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (!roles.length) return <p className="text-sm text-ink/60">Sin errores en este filtro.</p>;
  return (
    <div className="space-y-2">
      {roles.map((r) => (
        <div key={r.key} className="rounded-xl border-2 border-ink/20">
          <div className="flex flex-wrap items-center gap-2 bg-ink/5 px-3 py-2">
            <b className="font-display text-sm">{r.label}</b>
            <span className={`${chip} bg-coral/30`}>{r.total}</span>
            <CategoryChips categories={r.categories} />
          </div>
          <ul className="divide-y-2 divide-ink/10">
            {r.users.map((u) => {
              const isOpen = open[u.key] ?? false;
              return (
                <li key={u.key} className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => setOpen((o) => ({ ...o, [u.key]: !isOpen }))}
                    className="flex w-full flex-wrap items-center gap-2 text-left text-sm"
                    aria-expanded={isOpen}
                  >
                    {isOpen ? (
                      <ChevronDown className="size-4 shrink-0" />
                    ) : (
                      <ChevronRight className="size-4 shrink-0" />
                    )}
                    <span className="font-semibold">{u.label}</span>
                    <span className={`${chip} bg-card`}>{u.total}</span>
                    <span className="text-[11px] text-ink/60">último {logDateTime(u.last)}</span>
                  </button>
                  {isOpen && (
                    <ul className="mt-2 space-y-1 pl-6">
                      {u.flows.map((f) => (
                        <li key={f.key} className="text-xs">
                          <span className="font-semibold">{f.label}</span>{" "}
                          <span className="text-ink/60">
                            ×{f.total} · {logDateTime(f.last)}
                          </span>
                          {f.lastMessage && (
                            <span className="block break-words text-ink/70">{f.lastMessage}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/**
 * Panel del motor de errores: qué flujos y pantallas fallan, a qué rol y a
 * qué persona, y (en el panel SaaS) en qué sucursal.
 */
export function ErrorsPanel({
  rows,
  multiSucursal = false,
  truncated = false,
}: {
  rows: ErrorRowInput[];
  multiSucursal?: boolean;
  truncated?: boolean;
}) {
  const [category, setCategory] = useState<ErrorCategory | "">("");
  const [role, setRole] = useState("");
  const all = useMemo(() => summarizeErrors(rows), [rows]);
  const filtered = useMemo(
    () =>
      summarizeErrors(
        all.items.filter(
          (it) => (!category || it.category === category) && (!role || it.roleKey === role),
        ),
      ),
    [all, category, role],
  );
  const pantallas = filtered.items.filter((i) => i.origin === "vista").length;

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-4">
        {[
          { t: "Errores", v: filtered.total },
          { t: "Personas afectadas", v: filtered.affectedUsers },
          { t: "Flujos con fallas", v: filtered.flows.length },
          { t: "Pantallas caídas", v: pantallas },
        ].map((k) => (
          <div key={k.t} className={`${card} py-3`}>
            <p className="text-[11px] uppercase tracking-wide text-ink/50">{k.t}</p>
            <p className="font-display text-xl font-bold">{k.v.toLocaleString("es-CL")}</p>
          </div>
        ))}
      </div>
      {truncated && (
        <p className="text-[11px] text-ink/60">
          Se muestran los 2.000 errores más recientes del período. Acorta el rango para ver todo.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold text-ink/60">Tipo:</span>
        <button
          className={`${chip} ${category === "" ? "bg-ink text-canvas" : "bg-card"}`}
          onClick={() => setCategory("")}
        >
          Todos
        </button>
        {(Object.keys(all.categories) as ErrorCategory[]).map((c) => (
          <button
            key={c}
            className={`${chip} ${category === c ? "bg-ink text-canvas" : CATEGORY_TONE[c]}`}
            onClick={() => setCategory(category === c ? "" : c)}
          >
            {ERROR_CATEGORY_LABEL[c]} {all.categories[c]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold text-ink/60">Rol:</span>
        <button
          className={`${chip} ${role === "" ? "bg-ink text-canvas" : "bg-card"}`}
          onClick={() => setRole("")}
        >
          Todos
        </button>
        {all.roles.map((r) => (
          <button
            key={r.key}
            className={`${chip} ${role === r.key ? "bg-ink text-canvas" : "bg-card"}`}
            onClick={() => setRole(role === r.key ? "" : r.key)}
          >
            {r.label} {r.total}
          </button>
        ))}
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <div className={`${card} space-y-3`}>
          <h3 className="font-display text-base font-semibold">Por rol y usuario</h3>
          {multiSucursal ? (
            filtered.sucursales.map((s) => (
              <div key={s.key} className="space-y-2">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  {s.label} <span className={`${chip} bg-coral/30`}>{s.total}</span>
                </p>
                <RoleTree roles={s.roles} />
              </div>
            ))
          ) : (
            <RoleTree roles={filtered.roles} />
          )}
        </div>

        <div className="space-y-3">
          <div className={`${card} space-y-2`}>
            <h3 className="font-display text-base font-semibold">
              Flujos y pantallas con más fallas
            </h3>
            {filtered.flows.slice(0, 12).map((f) => (
              <div key={f.key} className="border-t-2 border-ink/10 pt-2 text-sm first:border-t-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{f.label}</span>
                  <span className={`${chip} bg-coral/30`}>{f.total}</span>
                  <CategoryChips categories={f.categories} />
                </div>
                {f.lastMessage && (
                  <p className="break-words text-xs text-ink/70">{f.lastMessage}</p>
                )}
              </div>
            ))}
            {!filtered.flows.length && <p className="text-sm text-ink/60">Nada que mostrar.</p>}
          </div>

          <div className={`${card} space-y-2`}>
            <h3 className="font-display text-base font-semibold">Por vista</h3>
            <div className="flex flex-wrap gap-2">
              {filtered.views.map((v) => (
                <span key={v.key} className={`${chip} bg-card`}>
                  {viewLabel(v.key)} {v.total}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className={`${card} space-y-1`}>
        <h3 className="font-display text-base font-semibold">Últimos errores</h3>
        {filtered.items.slice(0, 40).map((it) => (
          <div key={it.id} className="border-t-2 border-ink/10 py-2 text-xs first:border-t-0">
            <div className="flex flex-wrap items-center gap-2">
              <AlertTriangle className="size-3.5 shrink-0" />
              <span className="font-semibold">{logDateTime(it.createdAt)}</span>
              {multiSucursal && <span>{it.sucursalLabel}</span>}
              <span>
                {it.userLabel} · {it.roleLabel}
              </span>
              <span className={`${chip} px-1.5 py-0 ${CATEGORY_TONE[it.category]}`}>
                {ERROR_CATEGORY_LABEL[it.category]}
              </span>
              <span className="text-ink/60">
                {originLabel(it.origin)} · {it.flowKey} · {viewLabel(it.view)}
              </span>
            </div>
            {it.message && <p className="mt-0.5 break-words text-ink/80">{it.message}</p>}
          </div>
        ))}
        {!filtered.items.length && (
          <p className="text-sm text-ink/60">Sin errores en el período.</p>
        )}
      </div>
    </div>
  );
}
