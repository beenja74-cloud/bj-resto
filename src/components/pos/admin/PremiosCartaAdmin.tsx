import { Switch } from "@/components/ui/switch";
import type { CartaTheme } from "@/lib/carta-theme";

/* ================================================================
 * Editor de los textos de «Gana premios» de la carta pública.
 *
 * Vive dentro del formulario de «Carta y QR»: se guarda junto con el
 * resto de la personalización (un solo botón Guardar).
 * ============================================================== */

const label = "text-[11px] font-semibold uppercase tracking-wide text-ink/50";
const field = "mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm outline-none";
const sub = "text-[11px] font-semibold text-ink/60";

type Patch = Partial<CartaTheme>;

function Dinero({
  valor,
  onChange,
  ayuda,
}: {
  valor: number;
  onChange: (n: number) => void;
  ayuda?: string;
}) {
  return (
    <label className="block">
      <span className={sub}>Descuento en pesos (opcional)</span>
      <input
        inputMode="numeric"
        value={valor ? String(valor) : ""}
        onChange={(e) =>
          onChange(Math.max(0, Math.trunc(Number(e.target.value.replace(/[^\d]/g, "")) || 0)))
        }
        className={field}
        placeholder="0"
      />
      <span className="mt-0.5 block text-[11px] text-ink/45">
        {ayuda ?? "Déjalo en 0 si el premio se entrega en especie (un café, un postre…)."}
      </span>
    </label>
  );
}

function Bloque({
  titulo,
  ayuda,
  activo,
  onToggle,
  children,
}: {
  titulo: string;
  ayuda: string;
  activo: boolean;
  onToggle: (v: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border-2 border-ink/20 bg-card p-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{titulo}</p>
          <p className="mt-0.5 text-[11px] text-ink/45">{ayuda}</p>
        </div>
        <Switch checked={activo} onCheckedChange={onToggle} aria-label={`Activar ${titulo}`} />
      </div>
      {activo && <div className="mt-2 grid gap-2">{children}</div>}
    </div>
  );
}

export function PremiosCartaAdmin({
  form,
  set,
}: {
  form: CartaTheme;
  set: (patch: Patch) => void;
}) {
  const activas = [
    form.review_enabled,
    form.photo_enabled,
    form.referral_enabled,
    form.birthday_enabled,
  ].filter(Boolean).length;

  return (
    <div className="rounded-xl border-2 border-ink/20 bg-canvas p-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Gana premios con nosotros 🎁</p>
          <p className="mt-0.5 text-[11px] text-ink/45">
            Tarjeta al pie de la carta con las formas de ganar. El cliente pide su código y lo
            muestra en caja; el cumpleaños lo registra el garzón en el salón.
          </p>
        </div>
        <Switch
          checked={form.rewards_enabled}
          onCheckedChange={(v) => set({ rewards_enabled: v })}
          aria-label="Activar la tarjeta de premios"
        />
      </div>

      <p
        className={`mt-2 rounded-lg border-2 px-2.5 py-1.5 text-[11px] font-semibold ${
          form.rewards_enabled ? "border-ink bg-lime/40" : "border-dashed border-ink/30 text-ink/50"
        }`}
      >
        {form.rewards_enabled
          ? activas > 0
            ? `Activa · ${activas} forma${activas === 1 ? "" : "s"} de ganar visible${activas === 1 ? "" : "s"}`
            : "Activa, pero sin ninguna forma de ganar encendida: la tarjeta no se muestra"
          : "Apagada · los clientes no ven la tarjeta de premios"}
      </p>

      <div className="mt-3 rounded-xl border-2 border-dashed border-ink/30 bg-card px-3 py-2.5 text-[11px] text-ink/65">
        <p className="font-semibold text-ink">Cómo funciona en caja</p>
        <ol className="mt-1 list-decimal space-y-0.5 pl-4">
          <li>El cliente pide su código desde la carta o el garzón registra el premio.</li>
          <li>Caja valida el código antes de cobrar y aplica el descuento configurado.</li>
          <li>Al cerrar el cobro, el código queda canjeado una sola vez.</li>
        </ol>
        <p className="mt-1">
          Si el descuento es $0, el premio se entrega en especie (por ejemplo, un café o postre).
        </p>
      </div>

      {form.rewards_enabled && (
        <div className="mt-3 grid gap-3">
          <label className="block">
            <span className={label}>Título de la tarjeta</span>
            <input
              value={form.rewards_title}
              maxLength={90}
              onChange={(e) => set({ rewards_title: e.target.value })}
              className={field}
              placeholder="Gana premios con nosotros 🎁"
            />
          </label>
          <label className="block">
            <span className={label}>Texto de presentación</span>
            <input
              value={form.rewards_text}
              maxLength={140}
              onChange={(e) => set({ rewards_text: e.target.value })}
              className={field}
              placeholder="Elige cómo quieres ganar tu premio."
            />
          </label>

          <Bloque
            titulo="Reseña en Google ⭐"
            ayuda="El cliente deja 5 estrellas y recibe un código."
            activo={form.review_enabled}
            onToggle={(v) => set({ review_enabled: v })}
          >
            <label className="block">
              <span className={sub}>Título</span>
              <input
                value={form.review_title}
                maxLength={90}
                onChange={(e) => set({ review_title: e.target.value })}
                className={field}
                placeholder="Déjanos 5 estrellas en Google ⭐"
              />
            </label>
            <label className="block">
              <span className={sub}>Texto</span>
              <input
                value={form.review_text}
                maxLength={140}
                onChange={(e) => set({ review_text: e.target.value })}
                className={field}
                placeholder="Cuéntale al mundo cómo lo pasaste."
              />
            </label>
            <p className="rounded-xl border-2 border-dashed border-ink/30 px-2.5 py-1.5 text-[11px] font-semibold text-ink/60">
              Usa el enlace de reseña configurado más arriba, en el bloque «Reseña en Google ⭐».
            </p>
            <label className="block">
              <span className={sub}>Premio</span>
              <input
                value={form.review_reward}
                maxLength={90}
                onChange={(e) => set({ review_reward: e.target.value })}
                className={field}
                placeholder="Un postre de regalo"
              />
            </label>
            <Dinero valor={form.review_discount} onChange={(n) => set({ review_discount: n })} />
          </Bloque>

          <Bloque
            titulo="Foto en redes 📸"
            ayuda="El cliente sube una historia etiquetando al local."
            activo={form.photo_enabled}
            onToggle={(v) => set({ photo_enabled: v })}
          >
            <label className="block">
              <span className={sub}>Título</span>
              <input
                value={form.photo_title}
                maxLength={90}
                onChange={(e) => set({ photo_title: e.target.value })}
                className={field}
                placeholder="Súbenos una foto 📸"
              />
            </label>
            <label className="block">
              <span className={sub}>Texto</span>
              <input
                value={form.photo_text}
                maxLength={140}
                onChange={(e) => set({ photo_text: e.target.value })}
                className={field}
                placeholder="Etiquétanos en tu historia y muéstrala en caja."
              />
            </label>
            <label className="block">
              <span className={sub}>Etiqueta que deben usar</span>
              <input
                value={form.photo_tag}
                maxLength={60}
                onChange={(e) => set({ photo_tag: e.target.value })}
                className={field}
                placeholder="@mirestaurante"
              />
            </label>
            <label className="block">
              <span className={sub}>Premio</span>
              <input
                value={form.photo_reward}
                maxLength={90}
                onChange={(e) => set({ photo_reward: e.target.value })}
                className={field}
                placeholder="Un café de regalo"
              />
            </label>
            <Dinero valor={form.photo_discount} onChange={(n) => set({ photo_discount: n })} />
          </Bloque>

          <Bloque
            titulo="Recomendación 🤝"
            ayuda="El cliente trae a un amigo y ganan los dos."
            activo={form.referral_enabled}
            onToggle={(v) => set({ referral_enabled: v })}
          >
            <label className="block">
              <span className={sub}>Título</span>
              <input
                value={form.referral_title}
                maxLength={90}
                onChange={(e) => set({ referral_title: e.target.value })}
                className={field}
                placeholder="Trae a un amigo 🤝"
              />
            </label>
            <label className="block">
              <span className={sub}>Texto</span>
              <input
                value={form.referral_text}
                maxLength={140}
                onChange={(e) => set({ referral_text: e.target.value })}
                className={field}
                placeholder="Comparte tu código: ganan los dos."
              />
            </label>
            <label className="block">
              <span className={sub}>Premio</span>
              <input
                value={form.referral_reward}
                maxLength={90}
                onChange={(e) => set({ referral_reward: e.target.value })}
                className={field}
                placeholder="Descuento para los dos"
              />
            </label>
            <Dinero
              valor={form.referral_discount}
              onChange={(n) => set({ referral_discount: n })}
            />
          </Bloque>

          <Bloque
            titulo="Cumpleaños 🎂"
            ayuda="Sólo se muestra como aviso: el garzón lo registra en el salón."
            activo={form.birthday_enabled}
            onToggle={(v) => set({ birthday_enabled: v })}
          >
            <label className="block">
              <span className={sub}>Título</span>
              <input
                value={form.birthday_title}
                maxLength={90}
                onChange={(e) => set({ birthday_title: e.target.value })}
                className={field}
                placeholder="¿Estás de cumpleaños? 🎂"
              />
            </label>
            <label className="block">
              <span className={sub}>Texto</span>
              <input
                value={form.birthday_text}
                maxLength={140}
                onChange={(e) => set({ birthday_text: e.target.value })}
                className={field}
                placeholder="Avísale a tu garzón y celebramos contigo."
              />
            </label>
            <label className="block">
              <span className={sub}>Premio</span>
              <input
                value={form.birthday_reward}
                maxLength={90}
                onChange={(e) => set({ birthday_reward: e.target.value })}
                className={field}
                placeholder="Descuento de cumpleaños"
              />
            </label>
            <Dinero
              valor={form.birthday_discount}
              onChange={(n) => set({ birthday_discount: n })}
            />
          </Bloque>
        </div>
      )}
    </div>
  );
}
