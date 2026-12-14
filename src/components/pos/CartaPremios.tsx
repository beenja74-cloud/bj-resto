import { useState, type CSSProperties } from "react";

import { solicitarPremio, type PremioTipo } from "@/lib/premios";
import { reviewHref, type CartaTheme } from "@/lib/carta-theme";
import { formatCLP } from "@/lib/pos-data";

/* ================================================================
 * Bloque «Gana premios» de la carta pública.
 *
 * Muestra sólo las formas de ganar que el admin dejó activas. El cliente
 * toca una y recibe un código único para mostrar en caja. El cumpleaños
 * no se pide desde aquí: lo registra el garzón en el salón.
 * ============================================================== */

interface Opcion {
  tipo: PremioTipo | "cumpleanos";
  emoji: string;
  titulo: string;
  texto: string;
  premio: string;
  descuento: number;
  /** Enlace opcional (reseña en Google). */
  enlace?: string | undefined;
  enlaceLabel?: string | undefined;
  /** Etiqueta a copiar (redes). */
  etiqueta?: string | undefined;
  /** El cumpleaños no entrega código desde la carta. */
  soloAviso?: boolean | undefined;
}

function opciones(theme: CartaTheme): Opcion[] {
  const lista: Opcion[] = [];
  if (theme.review_enabled) {
    lista.push({
      tipo: "resena",
      emoji: "⭐",
      titulo: theme.review_title,
      texto: theme.review_text,
      premio: theme.review_reward,
      descuento: theme.review_discount,
      enlace: reviewHref(theme) ?? undefined,
      enlaceLabel: "Abrir Google ⭐",
    });
  }
  if (theme.photo_enabled) {
    lista.push({
      tipo: "foto",
      emoji: "📸",
      titulo: theme.photo_title,
      texto: theme.photo_text,
      premio: theme.photo_reward,
      descuento: theme.photo_discount,
      etiqueta: theme.photo_tag.trim(),
    });
  }
  if (theme.referral_enabled) {
    lista.push({
      tipo: "recomendacion",
      emoji: "🤝",
      titulo: theme.referral_title,
      texto: theme.referral_text,
      premio: theme.referral_reward,
      descuento: theme.referral_discount,
    });
  }
  if (theme.birthday_enabled) {
    lista.push({
      tipo: "cumpleanos",
      emoji: "🎂",
      titulo: theme.birthday_title,
      texto: theme.birthday_text,
      premio: theme.birthday_reward,
      descuento: theme.birthday_discount,
      soloAviso: true,
    });
  }
  return lista;
}

export function CartaPremios({
  theme,
  mesa,
  cornerClass,
  brandSoft,
}: {
  theme: CartaTheme;
  /** Mesa del QR (`/carta?mesa=4`). Vacío si el cliente abrió el enlace suelto. */
  mesa: string;
  cornerClass: string;
  brandSoft?: CSSProperties | undefined;
}) {
  const lista = opciones(theme);
  const [codigos, setCodigos] = useState<Record<string, string>>({});
  const [avisos, setAvisos] = useState<Record<string, string>>({});
  const [cargando, setCargando] = useState<string>("");

  if (!theme.rewards_enabled || lista.length === 0) return null;

  async function pedir(o: Opcion) {
    if (o.soloAviso) return;
    setCargando(o.tipo);
    setAvisos((a) => ({ ...a, [o.tipo]: "" }));
    const { premio, error } = await solicitarPremio({
      tipo: o.tipo as PremioTipo,
      mesa,
      detalle: o.titulo,
    });
    setCargando("");
    if (!premio) {
      setAvisos((a) => ({
        ...a,
        [o.tipo]: error ?? "No pudimos generar tu código. Pídelo en caja mostrando esta pantalla.",
      }));
      return;
    }
    setCodigos((c) => ({ ...c, [o.tipo]: premio.codigo }));
    setAvisos((a) => ({
      ...a,
      [o.tipo]: premio.yaEmitido
        ? "Esta mesa ya pidió este premio hoy: usa el mismo código 😉"
        : "Muéstralo en caja para que lo aprueben.",
    }));
  }

  return (
    <section className="mt-6" aria-labelledby="carta-premios">
      <div
        style={brandSoft}
        className={`border-2 border-ink bg-card p-4 ${cornerClass} ${brandSoft ? "" : "bg-butter/30"}`}
      >
        <h2 id="carta-premios" className="text-center font-display text-lg font-bold">
          {theme.rewards_title || "Gana premios con nosotros 🎁"}
        </h2>
        {theme.rewards_text && (
          <p className="mt-1 text-center text-[12px] text-ink/60">{theme.rewards_text}</p>
        )}

        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {lista.map((o) => {
            const codigo = codigos[o.tipo] ?? "";
            const aviso = avisos[o.tipo] ?? "";
            return (
              <li
                key={o.tipo}
                className={`flex flex-col border-2 border-ink bg-canvas p-3 ${cornerClass}`}
              >
                <p className="text-2xl leading-none" aria-hidden>
                  {o.emoji}
                </p>
                <p className="mt-1 font-display text-sm font-bold">{o.titulo}</p>
                {o.texto && <p className="mt-0.5 text-[11px] text-ink/60">{o.texto}</p>}

                {(o.premio || o.descuento > 0) && (
                  <p className="mt-2 inline-flex w-fit items-center gap-1 rounded-lg border-2 border-ink bg-card px-2 py-1 text-[11px] font-semibold">
                    🎁 {o.premio || "Premio sorpresa"}
                    {o.descuento > 0 ? ` · −${formatCLP(o.descuento)}` : ""}
                  </p>
                )}

                {o.etiqueta && (
                  <p className="mt-1 text-[11px] font-semibold text-ink/70">
                    Etiquétanos: {o.etiqueta}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  {o.enlace && (
                    <a
                      href={o.enlace}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border-2 border-ink bg-card px-2.5 py-1.5 text-[11px] font-semibold transition hover:-translate-y-px"
                    >
                      {o.enlaceLabel ?? "Abrir enlace"}
                    </a>
                  )}
                  {o.soloAviso ? (
                    <span className="rounded-lg border-2 border-dashed border-ink px-2.5 py-1.5 text-[11px] font-semibold text-ink/60">
                      Avísale a tu garzón
                    </span>
                  ) : codigo ? (
                    <span className="rounded-lg border-2 border-ink bg-card px-2.5 py-1.5 font-mono text-sm font-bold tracking-[0.16em]">
                      {codigo}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void pedir(o)}
                      disabled={cargando === o.tipo}
                      className="rounded-lg border-2 border-ink bg-ink px-2.5 py-1.5 text-[11px] font-bold text-canvas transition hover:-translate-y-px disabled:opacity-50"
                    >
                      {cargando === o.tipo ? "Pidiendo…" : "Quiero mi código"}
                    </button>
                  )}
                </div>

                {aviso && <p className="mt-1.5 text-[11px] text-ink/60">{aviso}</p>}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
