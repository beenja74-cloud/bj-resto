import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BusyButton } from "@/components/pos/Loaders";
import { normalizeLogoUrl } from "@/lib/logo-url";
import { DEFAULT_BRANDING, getBranding, setBranding, type Branding } from "@/lib/branding";
import {
  DEFAULT_CARTA_THEME,
  brandStyles,
  fetchCartaTheme,
  isHex,
  saveCartaTheme,
  type CartaTheme,
} from "@/lib/carta-theme";
import { FondoCartaAdmin } from "@/components/pos/admin/FondoCartaAdmin";
import { printReceipt } from "@/lib/receipt";

/* ================================================================
 * Branding en impresiones · nombre, logo y textos de los tickets
 * ============================================================== */
export function BrandingAdmin() {
  const [form, setForm] = useState<Branding>(DEFAULT_BRANDING);

  useEffect(() => {
    setForm(getBranding());
  }, []);

  const field =
    "mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm outline-none";

  function save(e: React.FormEvent) {
    e.preventDefault();
    setBranding(form);
    toast.success("Branding guardado · así saldrán tus impresiones 🧾");
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <form onSubmit={save} className="space-y-3 rounded-2xl border-2 border-ink bg-card p-4">
          <div>
            <h2 className="font-display text-lg font-semibold">Branding en impresiones</h2>
            <p className="text-[11px] text-ink/50">
              Se aplica a boletas, precuentas y detalles de consumo impresos desde este equipo.
            </p>
          </div>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-ink/50">
              Nombre del local
            </span>
            <input
              required
              value={form.business}
              onChange={(e) => setForm({ ...form, business: e.target.value })}
              className={field}
              placeholder="Restaurante Mar y Tierra"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-ink/50">
              Bajada (dirección, teléfono, RUT)
            </span>
            <input
              value={form.subheader}
              onChange={(e) => setForm({ ...form, subheader: e.target.value })}
              className={field}
              placeholder="Av. Principal 123 · +56 9 1234 5678"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-ink/50">
              Mensaje al pie
            </span>
            <input
              value={form.footer}
              onChange={(e) => setForm({ ...form, footer: e.target.value })}
              className={field}
              placeholder="¡Gracias por tu visita!"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-ink/50">
              Logo (URL de imagen)
            </span>
            <input
              value={form.logoUrl}
              onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
              className={field}
              placeholder="https://…/logo.png"
            />
          </label>

          <div className="flex flex-wrap gap-2 pt-1">
            <BusyButton
              type="submit"
              busyLabel="Guardando…"
              className="rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-semibold text-lime-foreground"
            >
              Guardar branding
            </BusyButton>
            <BusyButton
              busyLabel="…"
              onClick={() => {
                setBranding(form);
                printReceipt({
                  kind: "precuenta",
                  ticket: "#PRUEBA",
                  tableCode: "1",
                  guests: 2,
                  dateLabel: new Date().toLocaleString("es-CL"),
                  items: [{ qty: 1, name: "Producto de prueba", total: 4990, unitPrice: 4990 }],
                  totals: { subtotal: 4990, descuento: 0, propina: 0, total: 4990 },
                });
              }}
              className="rounded-xl border-2 border-ink bg-butter px-4 py-2 text-sm font-semibold"
            >
              Imprimir prueba
            </BusyButton>
            <BusyButton
              busyLabel="…"
              onClick={() => {
                setForm(DEFAULT_BRANDING);
                setBranding(DEFAULT_BRANDING);
                toast.success("Branding restablecido");
              }}
              className="rounded-xl border-2 border-ink bg-card px-4 py-2 text-sm font-semibold"
            >
              Restablecer
            </BusyButton>
          </div>
        </form>

        <div className="rounded-2xl border-2 border-ink bg-canvas p-4">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
            Vista previa del ticket
          </p>
          <div className="mx-auto max-w-[260px] rounded-xl border-2 border-dashed border-ink/50 bg-card p-4 text-center font-mono text-[11px]">
            {form.logoUrl ? (
              <img
                src={form.logoUrl}
                alt="Logo del local"
                className="mx-auto mb-2 max-h-16 object-contain"
              />
            ) : null}
            <p className="font-display text-sm font-bold">{form.business || "Nombre del local"}</p>
            {form.subheader && <p className="text-ink/60">{form.subheader}</p>}
            <p className="my-2 border-y border-dashed border-ink/40 py-1 font-semibold">
              PRECUENTA
            </p>
            <div className="flex justify-between">
              <span>1× Producto</span>
              <span>$4.990</span>
            </div>
            <div className="mt-2 flex justify-between border-t border-ink/40 pt-1 font-bold">
              <span>TOTAL</span>
              <span>$4.990</span>
            </div>
            <p className="mt-3 text-ink/60">{form.footer || "¡Gracias por tu visita!"}</p>
          </div>
        </div>
      </div>
      <CartaIdentidadAdmin />
      <FondoCartaAdmin />
    </div>
  );
}

/* ================================================================
 * Identidad de la carta pública · lo que ven los clientes por QR
 * ============================================================== */
function CartaIdentidadAdmin() {
  const [form, setForm] = useState<CartaTheme>(DEFAULT_CARTA_THEME);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let vivo = true;
    void fetchCartaTheme().then((t) => {
      if (!vivo) return;
      setForm(t);
      setCargando(false);
    });
    return () => {
      vivo = false;
    };
  }, []);

  const field =
    "mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm outline-none";
  const label = "text-[11px] font-semibold uppercase tracking-wide text-ink/50";

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const logoUrl = normalizeLogoUrl(form.logo_url);
    if (form.logo_url.trim() && !logoUrl) {
      toast.error("El logo debe ser un enlace https:// o una ruta /manus-storage/.");
      return;
    }
    const hex = form.brand_hex.trim();
    if (hex && !isHex(hex)) {
      toast.error("El color propio debe ir en formato #RRGGBB");
      return;
    }
    const { error } = await saveCartaTheme({ ...form, logo_url: logoUrl, brand_hex: hex });
    if (error) toast.error(error);
    else toast.success("Identidad de la carta guardada 💛");
  }

  const brand = brandStyles(form);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <form onSubmit={guardar} className="space-y-3 rounded-2xl border-2 border-ink bg-card p-4">
        <div>
          <h2 className="font-display text-lg font-semibold">Identidad de la carta pública</h2>
          <p className="text-[11px] text-ink/50">
            Es lo que ven los clientes al escanear el QR de la mesa.
          </p>
        </div>

        <label className="block">
          <span className={label}>Nombre del local (título grande)</span>
          <input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className={field}
            placeholder="Nuestra carta"
          />
        </label>

        <label className="block">
          <span className={label}>Bajada (horario, dirección, especialidad)</span>
          <input
            value={form.tagline}
            onChange={(e) => setForm({ ...form, tagline: e.target.value })}
            className={field}
            placeholder="Cocina casera · Lunes a sábado de 12:00 a 23:00"
          />
        </label>

        <label className="block">
          <span className={label}>Logo (URL de imagen)</span>
          <input
            value={form.logo_url}
            onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
            className={field}
            placeholder="https://…/logo.png"
          />
          <button
            type="button"
            onClick={() => setForm({ ...form, logo_url: "" })}
            disabled={!form.logo_url}
            className="mt-2 rounded-lg border-2 border-ink bg-coral px-2.5 py-1.5 text-xs font-semibold text-coral-foreground disabled:cursor-not-allowed disabled:opacity-40"
          >
            Borrar logo de esta carta
          </button>
          <span className="mt-1 block text-[11px] text-ink/50">
            Al borrarlo, la carta mostrará el emoji del local o el respaldo global autorizado.
          </span>
        </label>

        <label className="block">
          <span className={label}>Imagen de portada (URL)</span>
          <input
            value={form.cover_url}
            onChange={(e) => setForm({ ...form, cover_url: e.target.value })}
            className={field}
            placeholder="https://…/portada.jpg"
          />
        </label>

        <label className="block">
          <span className={label}>Imagen de fondo del encabezado (URL)</span>
          <input
            value={form.header_bg_url}
            onChange={(e) => setForm({ ...form, header_bg_url: e.target.value })}
            className={field}
            placeholder="https://…/fondo-encabezado.jpg"
          />
          <span className="mt-1 block text-[11px] text-ink/50">
            Se muestra difuminada detrás del nombre del local.
          </span>
        </label>

        <label className="block">
          <span className={label}>Difuminado del fondo · {form.header_blur} px</span>
          <input
            type="range"
            min={0}
            max={24}
            step={1}
            value={form.header_blur}
            onChange={(e) => setForm({ ...form, header_blur: Number(e.target.value) })}
            className="mt-2 w-full accent-ink"
          />
        </label>

        <label className="block">
          <span className={label}>Etiqueta del encabezado</span>
          <input
            value={form.header_badge}
            onChange={(e) => setForm({ ...form, header_badge: e.target.value })}
            className={field}
            placeholder="Disponibilidad en vivo"
          />
        </label>

        <div className="block">
          <span className={label}>Color propio del local</span>
          <div className="mt-1 flex items-center gap-2">
            <input
              type="color"
              aria-label="Elegir color propio"
              value={isHex(form.brand_hex) ? form.brand_hex : "#ffd166"}
              onChange={(e) => setForm({ ...form, brand_hex: e.target.value })}
              className="size-10 shrink-0 cursor-pointer rounded-xl border-2 border-ink bg-canvas"
            />
            <input
              value={form.brand_hex}
              onChange={(e) => setForm({ ...form, brand_hex: e.target.value })}
              className={`${field} mt-0 font-mono`}
              placeholder="#RRGGBB (vacío usa el color de acento)"
            />
            {form.brand_hex && (
              <button
                type="button"
                onClick={() => setForm({ ...form, brand_hex: "" })}
                className="shrink-0 rounded-xl border-2 border-ink bg-card px-3 py-2 text-xs font-semibold"
              >
                Quitar
              </button>
            )}
          </div>
        </div>

        <div className="pt-1">
          <BusyButton
            type="submit"
            busyLabel="Guardando…"
            disabled={cargando}
            className="rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-semibold text-lime-foreground"
          >
            Guardar identidad de la carta
          </BusyButton>
        </div>
      </form>

      <div className="rounded-2xl border-2 border-ink bg-canvas p-4">
        <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
          Vista previa de la carta
        </p>
        <div className="overflow-hidden rounded-xl border-2 border-ink bg-card">
          {form.cover_url && (
            <img
              src={form.cover_url}
              alt="Portada del local"
              className="h-20 w-full border-b-2 border-ink object-cover"
            />
          )}
          <div className="flex items-center gap-2 p-3">
            {form.logo_url ? (
              <img
                src={form.logo_url}
                alt="Logo del local"
                className="size-9 shrink-0 rounded-lg border-2 border-ink object-contain"
              />
            ) : (
              <div
                style={brand?.solid}
                className={`grid size-9 shrink-0 place-items-center rounded-lg border-2 border-ink text-base ${brand ? "" : "bg-butter"}`}
              >
                {form.emoji || "🍽️"}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold">
                {form.title || "Nuestra carta"}
              </p>
              {form.tagline && <p className="truncate text-[11px] text-ink/55">{form.tagline}</p>}
            </div>
            {form.header_badge && (
              <span
                style={brand?.soft}
                className={`ml-auto shrink-0 rounded-lg border-2 border-ink px-2 py-0.5 text-[10px] font-semibold ${brand ? "" : "bg-lime/40"}`}
              >
                {form.header_badge}
              </span>
            )}
          </div>
          <div
            style={brand?.soft}
            className={`border-t-2 border-ink px-3 py-2 text-center font-display text-[12px] font-semibold ${brand ? "" : "bg-butter/50"}`}
          >
            {form.greeting || "¡Bienvenidos!"}
          </div>
          <div className="border-t-2 border-dashed border-ink/40 p-3">
            <div
              style={brand?.soft}
              className={`rounded-xl border-2 border-dashed border-ink p-3 text-center ${brand ? "" : "bg-butter/40"}`}
            >
              <p className="text-xl leading-none" aria-hidden>
                {form.coupon_emoji || "🎁"}
              </p>
              <p className="mt-1 text-[11px] font-bold">
                {form.coupon_title || "Toca para descubrir tu sorpresa"}
              </p>
            </div>
          </div>
        </div>
        <p className="mt-3 text-[11px] text-ink/50">
          Si algo no se guarda, ejecuta{" "}
          <span className="font-mono">supabase/pos-carta-branding.sql</span> en el editor SQL.
        </p>
      </div>
    </div>
  );
}
