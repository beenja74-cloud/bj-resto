import { useState, type FormEvent } from "react";
import { Gift, Sparkles } from "lucide-react";
import { bdmLoungeAssets } from "@/lib/bdm-lounge-assets";
import { supabase } from "@/integrations/supabase/client";

type ClubVariant = "default" | "bdm";
type ClubPanel = "registro" | null;

export function ClienteClubRegistro({
  slug,
  variant = "default",
}: {
  slug: string;
  variant?: ClubVariant;
}) {
  const [panel, setPanel] = useState<ClubPanel>(null);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const isBdm = variant === "bdm";
  const registrationOpen = panel === "registro";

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
      p_consentimiento_fidelidad: form.get("consentimiento-datos") === "on",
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
    const tokens = Number(row?.tokens ?? 0);
    setStatus({
      kind: "ok",
      text: `¡Listo! Tu saldo actual es ${tokens} tokens. Te reconoceremos en tus próximas visitas.`,
    });
    formElement.reset();
  }

  const registrationFormClass = isBdm
    ? "bdm-club-form"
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
                ? "Suma tokens en tus visitas y accede a premios e invitaciones. El correo es obligatorio para registrarte; tú eliges si recibes novedades."
                : "Regístrate con tu correo para crear tu membresía; tú decides si recibes promociones o invitaciones."}
            </p>
          </div>
        </div>

        <div className={isBdm ? "" : "mt-3 sm:mt-0"}>
          <button
            type="button"
            onClick={() => {
              setPanel(registrationOpen ? null : "registro");
              setStatus(null);
            }}
            className={
              isBdm
                ? "bdm-club-trigger"
                : "w-full rounded-xl border-2 border-ink bg-ink px-4 py-2.5 text-sm font-bold text-canvas sm:w-auto sm:shrink-0"
            }
            aria-expanded={registrationOpen}
            aria-controls="club-registro-form"
          >
            {registrationOpen ? "Cerrar registro" : isBdm ? "Crear mi membresía" : "Unirme al club"}
          </button>
        </div>

        <p className={isBdm ? "mt-3 text-sm" : "mt-3 text-sm sm:mt-4"}>
          <a
            href={`/cliente?sucursal=${encodeURIComponent(slug)}`}
            className="font-semibold underline underline-offset-4"
          >
            {isBdm
              ? "Ya soy socio: entrar y ver mi Club con Google"
              : "Ya soy miembro: ver mi Club con Google"}
          </a>
        </p>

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
            <label className="text-sm font-semibold">
              Correo electrónico
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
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
              El correo que registres debe ser el mismo de tu cuenta Google. Para vincular y ver tu
              historial usaremos sólo el correo Google verificado de este local; no consultamos
              tarjetas por teléfono. Promociones e invitaciones siguen siendo opcionales.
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
      </div>
    </section>
  );
}
