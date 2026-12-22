import { createFileRoute } from "@tanstack/react-router";
import { Honeypot } from "@/components/pos/Honeypot";
import { isHoneypotFilled } from "@/lib/honeypot";
import { trapIntruder } from "@/lib/traps";
import { BriefcaseBusiness, CheckCircle2, Send, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { PublicPage } from "@/components/public/PublicSite";
import { solicitarColaboracion } from "@/lib/colaboraciones";
import { BJRESTO_SAAS_WORDMARK_URL } from "@/components/brand-assets";

const pageTitle = "Trabaja con nosotros · BJresto";
const pageDescription = "Cuéntanos cómo te gustaría colaborar con BJresto.";
const socialImage = `https://bjresto.com${BJRESTO_SAAS_WORDMARK_URL}`;

export const Route = createFileRoute("/trabaja-con-nosotros")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: pageTitle },
      { name: "description", content: pageDescription },
      { property: "og:title", content: pageTitle },
      {
        property: "og:description",
        content: pageDescription,
      },
      { property: "og:url", content: "https://bjresto.com/trabaja-con-nosotros" },
      { property: "og:site_name", content: "BJresto" },
      { property: "og:image", content: socialImage },
      { property: "og:image:alt", content: "Logo de BJresto" },
      { name: "twitter:title", content: pageTitle },
      { name: "twitter:description", content: pageDescription },
      { name: "twitter:image", content: socialImage },
      { name: "twitter:image:alt", content: "Logo de BJresto" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "/trabaja-con-nosotros" }],
  }),
  component: WorkWithUsPage,
});

const field =
  "mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2.5 text-sm outline-none focus:shadow-[3px_3px_0_0_var(--color-ink)]";

function WorkWithUsPage() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isHoneypotFilled(event.currentTarget)) {
      trapIntruder("formulario_bot", { form: "postulacion" });
      return;
    }
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    const message = String(form.get("message") ?? "").trim();
    if (!name || !email || !message) {
      setSent(false);
      setError("Completa tu nombre, correo y mensaje para poder responderte.");
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setSent(false);
      setError("Revisa el formato del correo e inténtalo nuevamente.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      await solicitarColaboracion({ nombre: name, email, mensaje: message });
      setSent(true);
      event.currentTarget.reset();
    } catch (e) {
      setSent(false);
      setError(
        e instanceof Error ? e.message : "No pudimos registrar tu propuesta. Inténtalo de nuevo.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <PublicPage>
      <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
        <section className="space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-butter px-3 py-1.5 text-xs font-bold">
            <BriefcaseBusiness className="size-3.5" aria-hidden /> Colaboraciones abiertas
          </span>
          <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">
            Trabaja con nosotros.
          </h1>
          <p className="text-base leading-relaxed text-ink/65">
            Buscamos personas que entiendan la operación real: producto, diseño, desarrollo, soporte
            y experiencia gastronómica.
          </p>
          <ul className="space-y-2 text-sm text-ink/70">
            <li>• Proyectos con impacto visible en locales.</li>
            <li>• Comunicación directa y trabajo práctico.</li>
            <li>• Espacio para proponer, probar y mejorar.</li>
          </ul>
        </section>
        <form
          onSubmit={submit}
          className="rounded-3xl border-2 border-ink bg-card p-5 shadow-[5px_5px_0_0_var(--color-ink)] sm:p-7"
          noValidate
        >
          <Honeypot />
          <div className="space-y-4">
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-ink/60">
                Nombre
              </span>
              <input name="name" className={field} autoComplete="name" placeholder="Tu nombre" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-ink/60">
                Correo
              </span>
              <input
                name="email"
                type="email"
                className={field}
                autoComplete="email"
                placeholder="tu@correo.cl"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-ink/60">
                Cómo te gustaría colaborar
              </span>
              <textarea
                name="message"
                className={`${field} min-h-32 resize-y`}
                placeholder="Cuéntanos sobre tu experiencia o idea."
              />
            </label>
            {error ? (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-xl border-2 border-ink bg-coral/20 px-3 py-2 text-xs font-semibold"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                {error}
              </p>
            ) : null}
            {sent ? (
              <p
                role="status"
                className="flex items-start gap-2 rounded-xl border-2 border-ink bg-lime/40 px-3 py-2 text-xs font-semibold"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                Recibimos tu propuesta. El equipo desarrollador la revisará desde su panel y te
                responderá por correo.
              </p>
            ) : null}
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-ink bg-lime px-4 py-3 font-display text-sm font-bold shadow-[3px_3px_0_0_var(--color-ink)]"
              disabled={busy}
            >
              <Send className={`size-4 ${busy ? "animate-pulse" : ""}`} aria-hidden />
              {busy ? "Guardando propuesta…" : "Enviar propuesta"}
            </button>
          </div>
        </form>
      </div>
    </PublicPage>
  );
}
