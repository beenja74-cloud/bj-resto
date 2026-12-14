import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { BusyButton } from "@/components/pos/Loaders";
import { PosSectionTitle } from "@/components/pos/PosPrimitives";
import { Switch } from "@/components/ui/switch";
import { cuponStats, type CuponStats } from "@/lib/cupones";
import { CartaView } from "@/components/pos/CartaView";
import { PremiosCartaAdmin } from "@/components/pos/admin/PremiosCartaAdmin";
import { ResenaCartaAdmin } from "@/components/pos/admin/ResenaCartaAdmin";
import {
  ACCENTS,
  ACCENT_LABEL,
  ANIMATIONS,
  ANIMATION_LABEL,
  CORNERS,
  CORNER_LABEL,
  DEFAULT_CARTA_THEME,
  accentBg,
  animationClass,
  cornerCard,
  SOCIALS,
  fetchCartaTheme,
  socialLinks,
  cartaPublicUrl,
  PUBLISHED_CARTA_BASE,
  saveCartaTheme,
  type CartaTheme,
} from "@/lib/carta-theme";

const EMOJIS = ["🍽️", "🍔", "🍕", "🍣", "🥗", "☕", "🍰", "🍬", "🔥", "🌮"];

/* ================================================================
 * Personalización de la carta · animación, colores y detalles dulces
 * Se guarda para todo el local: los clientes que abren el QR lo ven.
 * ============================================================== */
const EMOJIS_SORPRESA = ["🎁", "🌸", "🎈", "☕", "🍰", "🍬", "💛", "✨"];

export function CartaAdmin() {
  const [form, setForm] = useState<CartaTheme>(DEFAULT_CARTA_THEME);
  const [preview, setPreview] = useState(0);

  // El descuento se escribe libre y sólo se normaliza al salir del campo.
  const [descuentoTexto, setDescuentoTexto] = useState("");

  const themeQuery = useQuery({
    queryKey: ["admin", "carta-theme"],
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    queryFn: () => fetchCartaTheme(),
  });

  const statsQuery = useQuery({
    queryKey: ["admin", "cupon-stats"],
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    queryFn: () => cuponStats(),
  });

  const stats: CuponStats | null = statsQuery.data ?? null;

  useEffect(() => {
    const t = themeQuery.data;
    if (!t) return;
    setForm(t);
    setDescuentoTexto(t.coupon_discount ? String(t.coupon_discount) : "");
  }, [themeQuery.data]);

  const label = "text-[11px] font-semibold uppercase tracking-wide text-ink/50";
  const field =
    "mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm outline-none";

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await saveCartaTheme(form);
    if (error) {
      toast.error(`No se pudo guardar: ${error}`);
      return;
    }
    setPreview((n) => n + 1);
    toast.success("Personalización guardada · así verán tu carta 🍬");
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
      <form onSubmit={save} className="space-y-4 rounded-2xl border-2 border-ink bg-card p-4">
        <PosSectionTitle
          title="Personalización de la carta"
          description="Colores, animación y detalles dulces que ve el cliente al escanear el QR."
        />

        <div>
          <span className={label}>Animación de los platos</span>
          <div className="mt-1 flex flex-wrap gap-2">
            {ANIMATIONS.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setForm({ ...form, animation: a })}
                className={`rounded-xl border-2 border-ink px-3 py-1.5 text-xs font-semibold ${
                  form.animation === a ? "bg-ink text-canvas" : "bg-canvas"
                }`}
              >
                {ANIMATION_LABEL[a]}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className={label}>Color de acento</span>
          <div className="mt-1 flex flex-wrap gap-2">
            {ACCENTS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setForm({ ...form, accent: c })}
                className={`rounded-xl border-2 border-ink px-3 py-1.5 text-xs font-semibold ${accentBg[c]} ${
                  form.accent === c ? "ring-2 ring-ink ring-offset-2" : ""
                }`}
              >
                {ACCENT_LABEL[c]}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className={label}>Estilo de las tarjetas</span>
          <div className="mt-1 flex flex-wrap gap-2">
            {CORNERS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setForm({ ...form, corner: c })}
                className={`border-2 border-ink px-3 py-1.5 text-xs font-semibold ${cornerCard[c]} ${
                  form.corner === c ? "bg-ink text-canvas" : "bg-canvas"
                }`}
              >
                {CORNER_LABEL[c]}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className={label}>Ícono del local</span>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {EMOJIS.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => setForm({ ...form, emoji: e })}
                className={`grid size-10 place-items-center rounded-xl border-2 border-ink text-lg ${
                  form.emoji === e ? "bg-ink" : "bg-canvas"
                }`}
              >
                {e}
              </button>
            ))}
            <input
              value={form.emoji}
              maxLength={4}
              onChange={(e) => setForm({ ...form, emoji: e.target.value })}
              className="w-20 rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-center text-sm outline-none"
              aria-label="Emoji personalizado"
            />
          </div>
        </div>

        <label className="block">
          <span className={label}>Saludo de bienvenida</span>
          <input
            value={form.greeting}
            maxLength={90}
            onChange={(e) => setForm({ ...form, greeting: e.target.value })}
            className={field}
            placeholder="¡Bienvenidos! Que lo disfruten 💛"
          />
        </label>

        <label className="block">
          <span className={label}>Mensaje dulce al pie</span>
          <input
            value={form.footer}
            maxLength={90}
            onChange={(e) => setForm({ ...form, footer: e.target.value })}
            className={field}
            placeholder="¡Gracias por visitarnos! Vuelve pronto 🍬"
          />
        </label>

        <label className="block">
          <span className={label}>Letra chica del pie</span>
          <input
            value={form.footer_note}
            maxLength={160}
            onChange={(e) => setForm({ ...form, footer_note: e.target.value })}
            className={field}
            placeholder="Los precios pueden variar. Consulta por alérgenos."
          />
          <span className="mt-1 block text-[11px] text-ink/45">
            Déjalo vacío para no mostrar ninguna nota.
          </span>
        </label>

        <div className="rounded-xl border-2 border-ink/20 bg-canvas p-3">
          <span className={label}>Saludos según la hora</span>
          <p className="mt-0.5 text-[11px] text-ink/45">
            La carta saluda distinto en la mañana, la tarde y la noche. Si dejas uno vacío se usa el
            saludo de bienvenida.
          </p>
          <div className="mt-2 grid gap-2">
            <label className="block">
              <span className="text-[11px] font-semibold text-ink/60">☀️ Mañana (hasta 12:00)</span>
              <input
                value={form.greeting_morning}
                maxLength={90}
                onChange={(e) => setForm({ ...form, greeting_morning: e.target.value })}
                className={field}
                placeholder="¡Buenos días! ☀️ ¿Partimos con un café?"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold text-ink/60">
                🌞 Tarde (12:00 a 19:00)
              </span>
              <input
                value={form.greeting_afternoon}
                maxLength={90}
                onChange={(e) => setForm({ ...form, greeting_afternoon: e.target.value })}
                className={field}
                placeholder="¡Buenas tardes! 🌞 Hoy se antoja algo rico"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold text-ink/60">🌙 Noche (desde 19:00)</span>
              <input
                value={form.greeting_night}
                maxLength={90}
                onChange={(e) => setForm({ ...form, greeting_night: e.target.value })}
                className={field}
                placeholder="¡Buenas noches! 🌙 El postre es siempre buena idea"
              />
            </label>
          </div>
          <p className="mt-2 text-[11px] text-ink/45">
            Si el QR incluye la mesa (<code>/carta?mesa=4</code>), se agrega «Mesa 4, ya estamos con
            ustedes 💛».
          </p>
        </div>

        <div className="rounded-xl border-2 border-ink/20 bg-canvas p-3">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Recompensa del día 🎁</p>
              <p className="mt-0.5 text-[11px] text-ink/45">
                Actívala y escribe abajo cuál es la recompensa de hoy o de la noche. El cliente toca
                la tarjeta al pie de la carta y se revela.
              </p>
            </div>
            <Switch
              checked={form.coupon_enabled}
              onCheckedChange={(v) => setForm({ ...form, coupon_enabled: v })}
              aria-label="Activar la recompensa de la carta"
            />
          </div>
          <p
            className={`mt-2 rounded-lg border-2 px-2.5 py-1.5 text-[11px] font-semibold ${
              form.coupon_enabled
                ? "border-ink bg-lime/40"
                : "border-dashed border-ink/30 text-ink/50"
            }`}
          >
            {form.coupon_enabled
              ? `Activa · «${form.coupon_reward || "sin texto todavía"}»`
              : "Apagada · los clientes no ven ninguna recompensa"}
          </p>
          {form.coupon_enabled && (
            <div className="mt-2 grid gap-2">
              <label className="block">
                <span className="text-[11px] font-semibold text-ink/60">Texto antes de tocar</span>
                <input
                  value={form.coupon_title}
                  maxLength={90}
                  onChange={(e) => setForm({ ...form, coupon_title: e.target.value })}
                  className={field}
                  placeholder="Toca para descubrir tu sorpresa 🍬"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-ink/60">
                  ¿Cuál es la recompensa? (del día, de la noche…)
                </span>
                <input
                  value={form.coupon_reward}
                  maxLength={90}
                  onChange={(e) => setForm({ ...form, coupon_reward: e.target.value })}
                  className={field}
                  placeholder="¡Un café de regalo en tu próxima visita! ☕"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-ink/60">Letra chica</span>
                <input
                  value={form.coupon_note}
                  maxLength={90}
                  onChange={(e) => setForm({ ...form, coupon_note: e.target.value })}
                  className={field}
                  placeholder="Muéstralo en caja · válido en tu próxima visita"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-ink/60">
                  Prefijo del código único
                </span>
                <input
                  value={form.coupon_code_prefix}
                  maxLength={6}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      coupon_code_prefix: e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase(),
                    })
                  }
                  className={field}
                  placeholder="BJ"
                />
                <span className="mt-0.5 block text-[11px] text-ink/45">
                  Cada cliente recibe un código propio (ej:{" "}
                  <code>{(form.coupon_code_prefix || "BJ") + "-7K3Q2"}</code>) para canjear el
                  regalo una sola vez en caja.
                </span>
              </label>
              <div>
                <span className="text-[11px] font-semibold text-ink/60">Tipo de sorpresa</span>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {EMOJIS_SORPRESA.map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => setForm({ ...form, coupon_emoji: e })}
                      className={`grid size-9 place-items-center rounded-lg border-2 border-ink text-lg ${
                        form.coupon_emoji === e ? "bg-ink text-canvas" : "bg-card"
                      }`}
                      title={`Usar ${e}`}
                    >
                      {e}
                    </button>
                  ))}
                  <input
                    value={form.coupon_emoji}
                    maxLength={4}
                    onChange={(e) => setForm({ ...form, coupon_emoji: e.target.value })}
                    className="w-16 rounded-lg border-2 border-ink bg-card px-2 py-1.5 text-center text-lg"
                    aria-label="Emoji propio"
                  />
                </div>
                <span className="mt-0.5 block text-[11px] text-ink/45">
                  Este símbolo es el que ve el cliente en la tarjeta sorpresa.
                </span>
              </div>
              <label className="block">
                <span className="text-[11px] font-semibold text-ink/60">
                  Descuento del regalo (opcional, en pesos)
                </span>
                <input
                  inputMode="numeric"
                  value={descuentoTexto}
                  onChange={(e) => setDescuentoTexto(e.target.value)}
                  onBlur={() => {
                    const n = Math.max(
                      0,
                      Math.trunc(Number(descuentoTexto.replace(/[^\d]/g, "")) || 0),
                    );
                    setForm({ ...form, coupon_discount: n });
                    setDescuentoTexto(n ? String(n) : "");
                  }}
                  className={field}
                  placeholder="0"
                />
                <span className="mt-0.5 block text-[11px] text-ink/45">
                  Al validar el código en caja se aplica este descuento automáticamente. Déjalo en 0
                  si el premio se entrega en especie (un café, un postre…).
                </span>
              </label>
              {stats && (
                <p className="rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-[11px] font-semibold">
                  Sorpresas: {stats.emitidos} entregadas · {stats.canjeados} canjeadas · {stats.hoy}{" "}
                  hoy
                </p>
              )}
            </div>
          )}
        </div>

        <PremiosCartaAdmin form={form} set={(patch) => setForm((f) => ({ ...f, ...patch }))} />

        <div className="rounded-xl border-2 border-ink/20 bg-canvas p-3">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Abrir la carta por secciones 📑</p>
              <p className="mt-0.5 text-[11px] text-ink/45">
                Activado, el cliente ve una categoría a la vez y cambia con los botones de arriba
                (puede tocar «Ver todo»). Desactivado, se muestra la carta completa de corrido.
              </p>
            </div>
            <Switch
              checked={form.sections_mode}
              onCheckedChange={(v) => setForm({ ...form, sections_mode: v })}
              aria-label="Abrir la carta por secciones"
            />
          </div>
        </div>

        <div className="rounded-xl border-2 border-ink/20 bg-canvas p-3">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Mini juego retro en la carta 🕹️</p>
              <p className="mt-0.5 text-[11px] text-ink/45">
                Un «snake» de 8 bits donde la serpiente come antojos. Corre en el teléfono del
                cliente, no consume datos ni base: perfecto para la espera.
              </p>
            </div>
            <Switch
              checked={form.game_enabled}
              onCheckedChange={(v) => setForm({ ...form, game_enabled: v })}
              aria-label="Activar el mini juego de la carta"
            />
          </div>
          {form.game_enabled && (
            <label className="mt-2 block">
              <span className="text-[11px] font-semibold text-ink/60">Título del juego</span>
              <input
                value={form.game_title}
                maxLength={40}
                onChange={(e) => setForm({ ...form, game_title: e.target.value })}
                className={field}
                placeholder="Come todo lo que puedas 🍽️"
              />
            </label>
          )}
        </div>

        <div className="rounded-xl border-2 border-ink/20 bg-canvas p-3">
          <p className="text-sm font-semibold">Enlace público de la carta 🔗</p>
          <p className="mt-0.5 text-[11px] text-ink/45">
            Escribe aquí la dirección definitiva del local (por ejemplo https://mirestaurante.cl).
            Todos los códigos QR y el botón de compartir van a llevar al cliente a esa carta. Si lo
            dejas vacío, se usa la carta publicada en {PUBLISHED_CARTA_BASE}.
          </p>
          <input
            value={form.public_url}
            maxLength={200}
            inputMode="url"
            onChange={(e) => setForm({ ...form, public_url: e.target.value.trim() })}
            className={field}
            placeholder={PUBLISHED_CARTA_BASE}
          />
          <p className="mt-1 break-all text-[11px] text-ink/50">
            El QR apunta a <span className="font-semibold">{cartaPublicUrl(form)}</span>
          </p>
        </div>

        <div className="rounded-xl border-2 border-ink/20 bg-canvas p-3">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Compartir la carta entre clientes 📲</p>
              <p className="mt-0.5 text-[11px] text-ink/45">
                Al pie de la carta aparece el QR y un botón amable para pasarle la carta a quien
                está al lado (AirDrop, Bluetooth, WhatsApp, mensajes…).
              </p>
            </div>
            <Switch
              checked={form.share_enabled}
              onCheckedChange={(v) => setForm({ ...form, share_enabled: v })}
              aria-label="Activar el compartir de la carta"
            />
          </div>
          {form.share_enabled && (
            <div className="mt-2 grid gap-2">
              <label className="block">
                <span className="text-[11px] font-semibold text-ink/60">Título de la tarjeta</span>
                <input
                  value={form.share_title}
                  maxLength={90}
                  onChange={(e) => setForm({ ...form, share_title: e.target.value })}
                  className={field}
                  placeholder="Pásale la carta a quien está al lado 💛"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-ink/60">Mensaje</span>
                <input
                  value={form.share_text}
                  maxLength={140}
                  onChange={(e) => setForm({ ...form, share_text: e.target.value })}
                  className={field}
                  placeholder="Escanea el QR o toca el botón"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-ink/60">Texto del botón</span>
                <input
                  value={form.share_button_label}
                  maxLength={40}
                  onChange={(e) => setForm({ ...form, share_button_label: e.target.value })}
                  className={field}
                  placeholder="Compartir con quien está al lado"
                />
              </label>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <Switch
                  checked={form.share_qr_enabled}
                  onCheckedChange={(v) => setForm({ ...form, share_qr_enabled: v })}
                  aria-label="Mostrar el QR dentro de la carta"
                />
                Mostrar el QR de la carta dentro de la carta
              </label>
              {form.share_qr_enabled && (
                <label className="block">
                  <span className="text-[11px] font-semibold text-ink/60">Letra chica del QR</span>
                  <input
                    value={form.share_qr_note}
                    maxLength={60}
                    onChange={(e) => setForm({ ...form, share_qr_note: e.target.value })}
                    className={field}
                    placeholder="Apunta la cámara al código"
                  />
                </label>
              )}
            </div>
          )}
        </div>

        <label className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={form.sparkles}
            onChange={(e) => setForm({ ...form, sparkles: e.target.checked })}
            className="size-4 accent-ink"
          />
          Detalles dulces flotando (✨🍬) junto al ícono
        </label>

        <div className="rounded-xl border-2 border-ink/20 bg-canvas p-3">
          <span className={label}>Redes sociales del restorant</span>
          <p className="mt-0.5 text-[11px] text-ink/45">
            Aparecen al pie de la carta. Puedes poner el usuario (@mirestorant) o el enlace
            completo.
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {SOCIALS.map((s) => (
              <label key={s.key} className="block">
                <span className="text-[11px] font-semibold text-ink/60">
                  {s.icon} {s.label}
                </span>
                <input
                  value={form[s.key]}
                  maxLength={120}
                  onChange={(e) => setForm({ ...form, [s.key]: e.target.value })}
                  className={field}
                  placeholder={s.placeholder}
                />
              </label>
            ))}
          </div>
          {socialLinks(form).length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {socialLinks(form).map((s) => (
                <a
                  key={s.key}
                  href={s.href}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full border-2 border-ink bg-card px-2 py-0.5 text-[11px] font-semibold"
                >
                  {s.icon} {s.label}
                </a>
              ))}
            </div>
          )}
        </div>

        <ResenaCartaAdmin form={form} set={(patch) => setForm((f) => ({ ...f, ...patch }))} />

        <div className="flex flex-wrap gap-2 pt-1">
          <BusyButton
            type="submit"
            busyLabel="Guardando…"
            className="rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-semibold text-lime-foreground"
          >
            Guardar personalización
          </BusyButton>
          <BusyButton
            busyLabel="…"
            onClick={() => setForm(DEFAULT_CARTA_THEME)}
            className="rounded-xl border-2 border-ink bg-card px-4 py-2 text-sm font-semibold"
          >
            Restablecer
          </BusyButton>
        </div>

        <p className="text-[11px] text-ink/45">
          Si aparece un error al guardar, revisa las migraciones pendientes en{" "}
          <code>supabase/migrations/</code>.
        </p>
      </form>

      <div className="rounded-2xl border-2 border-ink bg-canvas p-4">
        <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
          Vista previa
        </p>
        <div
          className={`mb-4 flex items-center gap-3 border-2 border-ink bg-card p-3 ${cornerCard[form.corner]} ${animationClass[form.animation]}`}
          key={`${form.animation}-${form.corner}-${form.accent}`}
        >
          <div
            className={`grid size-11 place-items-center rounded-xl border-2 border-ink text-lg ${accentBg[form.accent]}`}
          >
            {form.emoji || "🍽️"}
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold">{form.greeting || "Sin saludo"}</p>
            <p className="text-[11px] text-ink/55">{form.footer || "Sin mensaje al pie"}</p>
          </div>
        </div>
        <div className="max-h-[520px] overflow-auto rounded-xl border-2 border-dashed border-ink/40">
          <CartaView refreshKey={preview} />
        </div>
      </div>
    </div>
  );
}
