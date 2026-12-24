import { useState, type FormEvent } from "react";
import { CreditCard, Gift, Search, Sparkles } from "lucide-react";
import { bdmLoungeAssets } from "@/lib/bdm-lounge-assets";
import { publicLoyaltyCard, type PublicLoyaltyCard } from "@/lib/operational-notices";
import { supabase } from "@/integrations/supabase/client";

type ClubVariant = "default" | "bdm";
type ClubPanel = "registro" | "tarjeta" | null;

export function ClienteClubRegistro({
  slug,
  variant = "default",
  showCardLookup = false,
  requireEmail = false,
}: {
  slug: string;
  variant?: ClubVariant;
  showCardLookup?: boolean;
  requireEmail?: boolean;
}) {
  const [panel, setPanel] = useState<ClubPanel>(null);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState("");
  const [card, setCard] = useState<PublicLoyaltyCard | null>(null);
  const [lookupMessage, setLookupMessage] = useState("");
  const [searching, setSearching] = useState(false);
  const isBdm = variant === "bdm";
  const registrationOpen = panel === "registro";
  const lookupOpen = panel === "tarjeta";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setStatus(null);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    if (isBdm && form.get("mayoria-edad") !== "on") {
      setBusy(false);
      setStatus({
        kind: "error",
        text: "Confirma que eres mayor de 18 años para unirte al Club BDM.",
      });
      return;
    }
    if (form.get("consentimiento-datos") !== "on") {
      setBusy(false);
      setStatus({
        kind: "error",
        text: "Debes aceptar la política de privacidad para registrarte.",
      });
      return;
    }
    const { data, error } = await supabase.rpc("pos_cliente_registro_publico", {
      p_slug: slug,
      p_nombre: String(form.get("nombre") ?? ""),
      p_telefono: String(form.get("telefono") ?? ""),
      p_email: String(form.get("email") ?? ""),
      p_newsletter: form.get("newsletter") === "on",
      p_eventos: form.get("eventos") === "on",
    });
    setBusy(false);
    if (error) {
      setStatus({ kind: "error", text: error.message || "No pudimos registrar tus datos." });
      return;
    }
    const row = Array.isArray(data) ? data[0] : data;
    setStatus({
      kind: "ok",
      text: `¡Listo! Ganaste ${Number(row?.tokens ?? 100)} tokens de bienvenida. Te reconoceremos en tus próximas visitas.`,
    });
    formElement.reset();
  }

  async function searchCard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearching(true);
    setLookupMessage("");
    setCard(null);
    try {
      const result = await publicLoyaltyCard(slug, phone);
      setCard(result.card);
      setLookupMessage(
        result.error ?? (!result.card ? "No encontramos una tarjeta con ese teléfono." : ""),
      );
    } catch {
      setLookupMessage("No pudimos consultar tu tarjeta. Inténtalo nuevamente.");
    } finally {
      setSearching(false);
    }
  }

  const registrationFormClass = isBdm
    ? "bdm-club-form"
    : showCardLookup
      ? "mt-4 grid gap-3 border-t-2 border-ink/20 pt-4 sm:grid-cols-2"
      : "mt-3 grid gap-3 rounded-2xl border-2 border-ink bg-card p-4 sm:grid-cols-2 sm:p-5";

  return (
    <section
      id={isBdm ? "club" : undefined}
      className={isBdm ? "bdm-club-registration" : "mx-auto max-w-6xl px-4 pb-6 sm:px-8"}
      aria-labelledby="club-cliente"
    >
      {isBdm && (
        <div className="bdm-club-visual">
          <img
            src={bdmLoungeAssets.club}
            alt="Afiche de BDM Lounge con un cóctel de autor y el mensaje Un lugar para quedarse."
            loading="lazy"
            decoding="async"
          />
        </div>
      )}
      <div
        className={
          isBdm
            ? "bdm-club-card"
            : showCardLookup
              ? "rounded-2xl border-2 border-ink bg-lime/30 p-4 shadow-[4px_4px_0_0_var(--color-ink)] sm:p-5"
              : "rounded-2xl border-2 border-ink bg-lime/30 p-4 shadow-[4px_4px_0_0_var(--color-ink)] sm:flex sm:items-center sm:justify-between sm:gap-5 sm:p-5"
        }
      >
        <div className="flex gap-3">
          <span
            className={
              isBdm
                ? "bdm-club-icon"
                : "grid size-10 shrink-0 place-items-center rounded-xl border-2 border-ink bg-butter"
            }
          >
            <Gift className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            {isBdm ? (
              <>
                <p className="bdm-club-eyebrow">PARA QUIENES VUELVEN</p>
                <h2 className="bdm-club-title" id="club-cliente">
                  El Club BDM
                </h2>
              </>
            ) : (
              <p
                className="flex items-center gap-1 font-display text-lg font-bold"
                id="club-cliente"
              >
                Únete al club del local <Sparkles className="size-4" aria-hidden />
              </p>
            )}
            <p className={isBdm ? "bdm-club-description" : "mt-1 text-sm text-ink/70"}>
              {isBdm
                ? requireEmail
                  ? "Suma tokens en tus visitas y accede a premios e invitaciones. El correo es obligatorio para registrarte; tú eliges si recibes novedades."
                  : "Suma tokens en tus visitas, accede a premios y recibe invitaciones a eventos de BDM Lounge."
                : requireEmail
                  ? "Regístrate con tu correo para crear tu membresía; tú decides si recibes promociones o invitaciones."
                  : "Recibe tokens de bienvenida, premios, invitaciones a eventos y novedades. Sin contraseña y con control de tus preferencias."}
            </p>
          </div>
        </div>

        <div
          className={
            showCardLookup ? "mt-4 flex flex-col gap-2 sm:flex-row" : isBdm ? "" : "mt-3 sm:mt-0"
          }
        >
          <button
            type="button"
            onClick={() => {
              setPanel(registrationOpen ? null : "registro");
              setStatus(null);
            }}
            className={
              isBdm
                ? "bdm-club-trigger"
                : showCardLookup
                  ? "w-full rounded-xl border-2 border-ink bg-ink px-4 py-2.5 text-sm font-bold text-canvas sm:w-auto"
                  : "w-full rounded-xl border-2 border-ink bg-ink px-4 py-2.5 text-sm font-bold text-canvas sm:w-auto sm:shrink-0"
            }
            aria-expanded={registrationOpen}
            aria-controls="club-registro-form"
          >
            {registrationOpen
              ? "Cerrar registro"
              : isBdm || showCardLookup
                ? isBdm
                  ? "Crear mi membresía"
                  : "Unirme al club"
                : "Quiero participar"}
          </button>
          {showCardLookup && (
            <button
              type="button"
              onClick={() => {
                setPanel(lookupOpen ? null : "tarjeta");
                setLookupMessage("");
              }}
              className="w-full rounded-xl border-2 border-ink bg-card px-4 py-2.5 text-sm font-bold text-ink sm:w-auto"
              aria-expanded={lookupOpen}
              aria-controls="club-tarjeta-form"
            >
              {lookupOpen ? "Cerrar consulta" : isBdm ? "Ya soy miembro" : "Consultar mi tarjeta"}
            </button>
          )}
        </div>

        {isBdm ? (
          <p className="mt-3 text-sm">
            <a
              href={`/cliente?sucursal=${encodeURIComponent(slug)}`}
              className="font-semibold underline underline-offset-4"
            >
              Ya soy socio: entrar y ver mi Club con Google
            </a>
          </p>
        ) : null}

        {registrationOpen && (
          <form
            id="club-registro-form"
            onSubmit={(event) => void submit(event)}
            className={registrationFormClass}
          >
            {isBdm && (
              <p className="bdm-club-privacy sm:col-span-2">
                <strong>+18:</strong> BDM Lounge es un espacio para mayores de 18 años. El acceso y
                permanencia pueden estar sujetos a validación del local.
              </p>
            )}
            <label className="text-sm font-semibold">
              Nombre
              <input
                required
                name="nombre"
                autoComplete="name"
                className="mt-1 w-full rounded-lg border-2 border-ink bg-canvas px-3 py-2 font-normal"
              />
            </label>
            <label className="text-sm font-semibold">
              Teléfono
              <input
                required
                name="telefono"
                inputMode="tel"
                autoComplete="tel"
                className="mt-1 w-full rounded-lg border-2 border-ink bg-canvas px-3 py-2 font-normal"
              />
            </label>
            <label className={`text-sm font-semibold ${showCardLookup ? "sm:col-span-2" : ""}`}>
              Correo electrónico{" "}
              {!requireEmail && <span className="font-normal text-ink/50">(opcional)</span>}
              <input
                name="email"
                type="email"
                autoComplete="email"
                required={requireEmail}
                className="mt-1 w-full rounded-lg border-2 border-ink bg-canvas px-3 py-2 font-normal"
              />
            </label>
            <label className="flex gap-2 text-xs font-normal sm:col-span-2">
              <input name="newsletter" type="checkbox" className="mt-0.5 size-4 accent-ink" />
              Quiero recibir newsletter y promociones.
            </label>
            <label className="flex gap-2 text-xs font-normal sm:col-span-2">
              <input name="eventos" type="checkbox" className="mt-0.5 size-4 accent-ink" />
              Quiero recibir invitaciones y eventos del local.
            </label>
            {isBdm && (
              <label className="flex items-start gap-2 text-xs font-normal sm:col-span-2">
                <input
                  name="mayoria-edad"
                  type="checkbox"
                  required
                  className="mt-0.5 size-4 accent-ink"
                />
                Confirmo que soy mayor de 18 años y entiendo que BDM Lounge es un espacio para
                adultos.
              </label>
            )}
            <label className="flex items-start gap-2 text-xs font-normal sm:col-span-2">
              <input
                name="consentimiento-datos"
                type="checkbox"
                required
                className="mt-0.5 size-4 accent-ink"
              />
              <span>
                Acepto el tratamiento de mis datos para administrar mi membresía. Revisa la{" "}
                <a href="/privacidad" target="_blank" rel="noreferrer" className="underline">
                  Política de privacidad
                </a>
                .
              </span>
            </label>
            <p
              className={
                isBdm ? "bdm-club-privacy" : "text-[11px] leading-relaxed text-ink/55 sm:col-span-2"
              }
            >
              {requireEmail
                ? "Tu correo se guarda como contacto de membresía. Sólo enviaremos promociones o invitaciones si marcas esas preferencias; la consulta de sellos sigue vinculada a tu teléfono. Puedes pedir cambios o eliminación al local."
                : "Usaremos tus datos sólo para administrar tu participación, beneficios y preferencias. Puedes pedir cambios o eliminación al local."}
            </p>
            <button
              disabled={busy}
              className={
                isBdm
                  ? "bdm-club-submit"
                  : "rounded-xl border-2 border-ink bg-butter px-4 py-2.5 text-sm font-bold disabled:opacity-50 sm:col-span-2"
              }
            >
              {busy ? "Registrando…" : "Crear mi registro"}
            </button>
            {status && (
              <p
                role="status"
                className={`text-sm font-semibold sm:col-span-2 ${status.kind === "error" ? "text-coral" : "text-ink"}`}
              >
                {status.text}
              </p>
            )}
          </form>
        )}

        {showCardLookup && lookupOpen && (
          <form
            id="club-tarjeta-form"
            onSubmit={(event) => void searchCard(event)}
            className="mt-4 grid gap-3 border-t-2 border-ink/20 pt-4 sm:grid-cols-[minmax(0,1fr)_auto]"
          >
            <label className="text-sm font-semibold">
              Teléfono asociado a tu tarjeta
              <input
                required
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value);
                  setCard(null);
                  setLookupMessage("");
                }}
                placeholder="Tu teléfono"
                className="mt-1 w-full rounded-lg border-2 border-ink bg-card px-3 py-2 font-normal"
              />
            </label>
            <button
              type="submit"
              className="self-end rounded-lg border-2 border-ink bg-ink px-4 py-2 text-sm font-bold text-canvas disabled:opacity-50"
              disabled={searching || phone.replace(/\D/g, "").length < 8}
            >
              <Search className="mr-1 inline size-4" aria-hidden />
              {searching ? "Buscando…" : "Ver tarjeta"}
            </button>
            {lookupMessage && (
              <p role="status" className="text-sm text-coral sm:col-span-2">
                {lookupMessage}
              </p>
            )}
            {card && (
              <div className="rounded-xl border-2 border-ink bg-card p-3 sm:col-span-2">
                <p className="flex items-center gap-2 text-sm font-bold">
                  <CreditCard className="size-4" aria-hidden /> {card.nameMasked}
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
          </form>
        )}
      </div>
    </section>
  );
}
