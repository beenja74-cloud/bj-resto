import { Switch } from "@/components/ui/switch";
import { reviewLinkStatus, type CartaTheme } from "@/lib/carta-theme";

/* ================================================================
 * Reseña en Google ⭐ · un solo lugar donde se configura el enlace.
 *
 * Se guarda con el resto de «Carta y QR» (un solo botón Guardar) y el
 * botón aparece en la carta de todas las mesas.
 * ============================================================== */

const label = "text-[11px] font-semibold uppercase tracking-wide text-ink/50";
const field = "mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm outline-none";
const ayuda = "mt-0.5 block text-[11px] text-ink/45";

export function ResenaCartaAdmin({
  form,
  set,
}: {
  form: CartaTheme;
  set: (patch: Partial<CartaTheme>) => void;
}) {
  const estado = reviewLinkStatus(form);

  const avisoClase =
    estado.state === "invalido"
      ? "border-ink bg-coral/40"
      : estado.state === "vacio"
        ? "border-dashed border-ink/30 text-ink/60"
        : "border-ink bg-lime/40";

  return (
    <div className="rounded-xl border-2 border-ink/20 bg-canvas p-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Reseña en Google ⭐</p>
          <p className={ayuda}>
            Se configura una vez aquí y el botón aparece en la carta de todas las mesas, junto a las
            redes sociales.
          </p>
        </div>
        <Switch
          checked={form.review_always}
          onCheckedChange={(v) => set({ review_always: v })}
          aria-label="Mostrar el botón de reseña en la carta de todas las mesas"
        />
      </div>

      <p className="mt-2 text-[11px] font-semibold text-ink/70">
        Mostrar el botón de reseña en la carta de todas las mesas
      </p>

      <label className="mt-3 block">
        <span className={label}>Enlace de tu ficha de Google</span>
        <input
          value={form.review_url}
          maxLength={300}
          inputMode="url"
          onChange={(e) => set({ review_url: e.target.value.trim() })}
          className={field}
          placeholder="https://g.page/r/…"
        />
        <span className={ayuda}>
          Dónde encontrarlo: Google → tu negocio → «Pide reseñas» → copiar enlace. Ejemplo:
          https://g.page/r/…
        </span>
      </label>

      <p
        className={`mt-2 rounded-lg border-2 px-2.5 py-1.5 text-[11px] font-semibold ${avisoClase}`}
      >
        {estado.message}
      </p>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        {estado.href ? (
          <a
            href={estado.href}
            target="_blank"
            rel="noreferrer"
            className="rounded-xl border-2 border-ink bg-card px-3 py-1.5 text-[11px] font-semibold transition hover:-translate-y-px"
          >
            Probar enlace ↗
          </a>
        ) : (
          <span className="rounded-xl border-2 border-dashed border-ink/30 px-3 py-1.5 text-[11px] font-semibold text-ink/50">
            Probar enlace
          </span>
        )}
        <span className="text-[11px] text-ink/45">
          El enlace se abre con las 5 estrellas ya marcadas.
        </span>
      </div>

      <div className="mt-3 rounded-xl border-2 border-ink/20 bg-card p-3">
        <p className={label}>Así lo verá el cliente</p>
        <span className="mt-2 inline-flex items-center gap-1 rounded-full border-2 border-ink bg-canvas px-3 py-1 text-xs font-semibold">
          ⭐ Déjanos 5 estrellas
        </span>
        <p className={ayuda}>
          {form.review_always && estado.href
            ? "Visible al pie de la carta en todas las mesas."
            : "Ahora mismo no se muestra: enciende el interruptor y pega un enlace válido."}
        </p>
      </div>
    </div>
  );
}
