import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BusyButton } from "@/components/pos/Loaders";
import { formatCLP } from "@/lib/pos-data";
import {
  DEFAULT_TERMINAL,
  PROVIDERS,
  PROVIDER_LABEL,
  STATUS_LABEL,
  driverFor,
  type PaymentTerminal,
  type TerminalProvider,
} from "@/lib/pos-terminals";
import { useTerminals } from "@/store/terminals-store";

/* ================================================================
 * Terminales de pago · el admin conecta aquí cualquier máquina POS
 * (SumUp, Redelcom, Mercado Pago Point, BancoEstado/Compraquí…) sin
 * que haya que tocar el código de la caja.
 * ============================================================== */
export function TerminalesAdmin() {
  const { terminals, intents, loading, loaded, error, load, save, remove, charge } = useTerminals();
  const [draft, setDraft] = useState<PaymentTerminal>({ ...DEFAULT_TERMINAL });
  const [editing, setEditing] = useState<string | null>(null);

  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);

  const driver = driverFor(draft.provider);

  function reset() {
    setDraft({ ...DEFAULT_TERMINAL });
    setEditing(null);
  }

  async function run(fn: () => Promise<unknown>, ok: string) {
    try {
      await fn();
      toast.success(`${ok} 🧡`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error");
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border-2 border-ink bg-card p-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="font-display text-lg font-semibold">Terminales de pago</h2>
          <span className="text-[11px] text-ink/50">
            {terminals.length} máquina(s) configurada(s){loading ? " · sincronizando…" : ""}
          </span>
        </div>

        {error ? (
          <p className="mb-3 rounded-xl border-2 border-coral bg-coral/10 p-3 text-xs">
            {error} · ejecuta <code>supabase/pos-terminales-pago.sql</code> en el SQL Editor.
          </p>
        ) : null}

        <p className="mb-4 text-xs text-ink/60">
          Cada máquina usa su propio conector: SumUp abre su app en la tablet, Redelcom habla con el
          POS por la red del local, Mercado Pago Point cobra desde la nube y BancoEstado/Compraquí
          se cobra en la máquina y se confirma en la caja. Para sumar un proveedor nuevo basta
          agregar una fila aquí.
        </p>

        <div className="grid gap-4 md:grid-cols-2">
          {/* ---------------------------------------------- formulario */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.name.trim()) {
                toast.error("Ponle un nombre a la máquina");
                return;
              }
              const invalid = driverFor(draft.provider).validate(draft);
              if (invalid) {
                toast.error(invalid);
                return;
              }
              void run(
                () => save(editing ? { ...draft, id: editing } : draft),
                editing ? "Terminal actualizado" : "Terminal creado",
              ).then(reset);
            }}

            className="space-y-2"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
              {editing ? "Editar máquina" : "Nueva máquina"}
            </p>

            <input
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="SumUp de la barra"
              className="w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
            />

            <div className="flex flex-wrap gap-2">
              <select
                value={draft.provider}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    provider: e.target.value as TerminalProvider,
                    config: {},
                  })
                }
                className="flex-1 rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
              >
                {PROVIDERS.map((p) => (
                  <option key={p} value={p}>
                    {PROVIDER_LABEL[p]}
                  </option>
                ))}
              </select>
              <select
                value={draft.mode}
                onChange={(e) =>
                  setDraft({ ...draft, mode: e.target.value === "live" ? "live" : "test" })
                }
                className="rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
              >
                <option value="test">Pruebas</option>
                <option value="live">Producción</option>
              </select>
              <select
                value={draft.method}
                onChange={(e) =>
                  setDraft({ ...draft, method: e.target.value as PaymentTerminal["method"] })
                }
                className="rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
              >
                <option value="tarjeta">Se registra como tarjeta</option>
                <option value="transferencia">Se registra como transferencia</option>
                <option value="efectivo">Se registra como efectivo</option>
              </select>
            </div>

            {driver.transport === "bridge" ? (
              <input
                value={draft.bridgeUrl ?? ""}
                onChange={(e) => setDraft({ ...draft, bridgeUrl: e.target.value })}
                placeholder="Puente local · http://192.168.1.50:8080"
                className="w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
              />
            ) : null}

            {driver.fields.map((f) => (
              <label key={f.key} className="block text-xs">
                <span className="text-ink/60">
                  {f.label}
                  {f.required ? " *" : ""}
                  {f.hint ? ` · ${f.hint}` : ""}
                </span>
                <input
                  value={draft.config[f.key] ?? ""}
                  onChange={(e) =>
                    setDraft({ ...draft, config: { ...draft.config, [f.key]: e.target.value } })
                  }
                  className="mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
                />
              </label>
            ))}

            {driver.secrets?.length ? (
              <p className="rounded-xl border-2 border-dashed border-ink/40 p-2 text-[11px] text-ink/60">
                Este conector necesita el secreto <code>{driver.secrets.join(", ")}</code> guardado
                en el proyecto (nunca en la tablet).
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={draft.supportsTip}
                  onChange={(e) => setDraft({ ...draft, supportsTip: e.target.checked })}
                />
                Acepta propina en la máquina
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={draft.active}
                  onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                />
                Activa en caja
              </label>
            </div>

            <div className="flex gap-2">
              <BusyButton
                type="submit"
                className="rounded-xl border-2 border-ink bg-ink px-3 py-2 text-xs font-semibold text-canvas"
              >
                {editing ? "Guardar cambios" : "Agregar máquina"}
              </BusyButton>
              {editing ? (
                <button
                  type="button"
                  onClick={reset}
                  className="rounded-xl border-2 border-ink bg-card px-3 py-2 text-xs font-semibold"
                >
                  Cancelar
                </button>
              ) : null}
            </div>
          </form>

          {/* ---------------------------------------------- listado */}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
              Máquinas conectadas
            </p>
            {terminals.length === 0 ? (
              <p className="text-xs text-ink/60">Todavía no hay máquinas configuradas.</p>
            ) : null}
            {terminals.map((t) => (
              <div key={t.id} className="rounded-xl border-2 border-ink bg-canvas p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">
                    {t.name}{" "}
                    <span className="text-[11px] font-normal text-ink/50">
                      · {PROVIDER_LABEL[t.provider]} ·{" "}
                      {t.mode === "live" ? "producción" : "pruebas"}
                      {t.active ? "" : " · inactiva"}
                    </span>
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() =>
                        void run(
                          () =>
                            charge(t, {
                              amount: 100,
                              reference: "PRUEBA",
                              actorName: "admin",
                            }),
                          "Cobro de prueba enviado",
                        )
                      }
                      className="rounded-lg border-2 border-ink bg-card px-2 py-1 text-[11px] font-semibold"
                    >
                      Probar $100
                    </button>
                    <button
                      onClick={() => {
                        setDraft(t);
                        setEditing(t.id);
                      }}
                      className="rounded-lg border-2 border-ink bg-card px-2 py-1 text-[11px] font-semibold"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => void run(() => remove(t.id), "Terminal eliminado")}
                      className="rounded-lg border-2 border-coral bg-coral/10 px-2 py-1 text-[11px] font-semibold"
                    >
                      Borrar
                    </button>
                  </div>
                </div>
                {t.bridgeUrl ? (
                  <p className="mt-1 text-[11px] text-ink/50">Puente: {t.bridgeUrl}</p>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ---------------------------------------------- bitácora */}
      <div className="rounded-2xl border-2 border-ink bg-card p-4">
        <h3 className="mb-2 font-display text-base font-semibold">Últimos cobros en máquina</h3>
        {intents.length === 0 ? (
          <p className="text-xs text-ink/60">Sin intentos registrados todavía.</p>
        ) : (
          <ul className="space-y-1 text-xs">
            {intents.map((i) => (
              <li
                key={i.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-ink/20 px-3 py-2"
              >
                <span className="font-semibold">
                  {i.tableCode ?? "—"} · {formatCLP(i.amount)}
                </span>
                <span className="text-ink/60">
                  {i.terminalName ?? PROVIDER_LABEL[i.provider]} · {STATUS_LABEL[i.status]}
                  {i.authCode ? ` · aut. ${i.authCode}` : ""}
                  {i.cardLast4 ? ` · ****${i.cardLast4}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
