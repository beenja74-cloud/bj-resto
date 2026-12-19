import { useState } from "react";
import { CreditCard, Search, Sparkles } from "lucide-react";
import { publicLoyaltyCard, type PublicLoyaltyCard } from "@/lib/operational-notices";

export function ClienteTarjetaPublica({ slug }: { slug: string }) {
  const [phone, setPhone] = useState("");
  const [card, setCard] = useState<PublicLoyaltyCard | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function search() {
    setBusy(true);
    setMessage("");
    const result = await publicLoyaltyCard(slug, phone);
    setBusy(false);
    setCard(result.card);
    setMessage(
      result.error ?? (!result.card ? "No encontramos una tarjeta con ese teléfono." : ""),
    );
  }

  return (
    <section
      className="mx-auto mb-6 max-w-6xl px-4 sm:px-8"
      aria-labelledby="tarjeta-fidelidad-publica"
    >
      <div className="rounded-2xl border-2 border-ink bg-butter/40 p-4 shadow-[4px_4px_0_0_var(--color-ink)] sm:p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border-2 border-ink bg-card">
            <CreditCard className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="tarjeta-fidelidad-publica" className="font-display text-lg font-bold">
              Consulta tu tarjeta
            </h2>
            <p className="mt-1 text-sm text-ink/65">
              Escribe tu teléfono para ver tus sellos y si ya tienes un premio.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <label className="sr-only" htmlFor="tarjeta-telefono">
                Teléfono
              </label>
              <input
                id="tarjeta-telefono"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Tu teléfono"
                className="min-w-0 flex-1 rounded-lg border-2 border-ink bg-card px-3 py-2"
              />
              <button
                type="button"
                className="rounded-lg border-2 border-ink bg-ink px-4 py-2 text-sm font-bold text-canvas disabled:opacity-50"
                disabled={busy || phone.replace(/\D/g, "").length < 8}
                onClick={() => void search()}
              >
                <Search className="mr-1 inline size-4" aria-hidden />{" "}
                {busy ? "Buscando…" : "Ver tarjeta"}
              </button>
            </div>
            {message && (
              <p role="status" className="mt-2 text-sm text-coral">
                {message}
              </p>
            )}
            {card && (
              <div className="mt-3 rounded-xl border-2 border-ink bg-card p-3">
                <p className="flex items-center gap-2 text-sm font-bold">
                  <Sparkles className="size-4" aria-hidden /> {card.nameMasked}
                </p>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <strong className="font-display text-3xl">{card.stamps}</strong>
                  <span className="pb-1 text-sm text-ink/60">/ {card.goal} sellos</span>
                  {card.rewardReady && (
                    <span className="rounded-full border-2 border-ink bg-lime px-2 py-1 text-xs font-bold">
                      Premio listo{card.reward ? `: ${card.reward}` : ""}
                    </span>
                  )}
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full border border-ink bg-canvas">
                  <div
                    className="h-full bg-lime"
                    style={{ width: `${Math.min(100, (card.stamps / card.goal) * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
