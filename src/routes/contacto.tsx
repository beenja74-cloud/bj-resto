import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Mail, Send, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Honeypot } from "@/components/pos/Honeypot";
import { isHoneypotFilled } from "@/lib/honeypot";
import { PublicPage } from "@/components/public/PublicSite";
import { solicitarColaboracion } from "@/lib/colaboraciones";
import { trapIntruder } from "@/lib/traps";
import { BJRESTO_SAAS_WORDMARK_URL } from "@/components/brand-assets";

const pageTitle = "Contacto · BJresto";
const pageDescription =
  "Contacta a BJ Servicios Informáticos SpA sobre BJresto, demos, soporte y privacidad.";
const socialImage = `https://bjresto.com${BJRESTO_SAAS_WORDMARK_URL}`;

export const Route = createFileRoute("/contacto")({
  head: () => ({
    meta: [
      { title: pageTitle },
      { name: "description", content: pageDescription },
      { property: "og:type", content: "website" },
      { property: "og:title", content: pageTitle },
      { property: "og:description", content: pageDescription },
      { property: "og:url", content: "https://bjresto.com/contacto" },
      { property: "og:site_name", content: "BJresto" },
      { property: "og:image", content: socialImage },
      { property: "og:image:alt", content: "Logo de BJresto" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: pageTitle },
      { name: "twitter:description", content: pageDescription },
      { name: "twitter:image", content: socialImage },
      { name: "twitter:image:alt", content: "Logo de BJresto" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "/contacto" }],
  }),
  component: ContactPage,
});

const field =
  "mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2.5 text-sm outline-none focus:shadow-[3px_3px_0_0_var(--color-ink)]";

function ContactPage() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isHoneypotFilled(event.currentTarget)) {
      trapIntruder("formulario_bot", { form: "contacto" });
      return;
    }
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    const message = String(form.get("message") ?? "").trim();
    if (!name || !email || !message) {
      setError("Completa tu nombre, correo y mensaje.");
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError("Revisa el formato del correo.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      await solicitarColaboracion({ nombre: name, email, mensaje: message });
      setSent(true);
      event.currentTarget.reset();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos registrar tu mensaje.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PublicPage>
      <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
        <section className="space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-butter px-3 py-1.5 text-xs font-bold">
            <Mail className="size-3.5" /> Contacto
          </span>
          <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">
            Hablemos de tu operación.
          </h1>
          <p className="text-base leading-relaxed text-ink/65">
            Escríbenos por una demo, una consulta de soporte, una colaboración o una solicitud
            relacionada con tus datos.
          </p>
          <p className="text-sm text-ink/70">
            Correo general:{" "}
            <a href="mailto:hola@bjresto.cl" className="font-bold underline">
              hola@bjresto.cl
            </a>
          </p>
          <p className="text-sm text-ink/70">
            Privacidad:{" "}
            <a href="mailto:privacidad@bjresto.cl" className="font-bold underline">
              privacidad@bjresto.cl
            </a>
          </p>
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
                Mensaje
              </span>
              <textarea
                name="message"
                className={`${field} min-h-36 resize-y`}
                placeholder="Cuéntanos en qué podemos ayudarte."
              />
            </label>
            <p className="text-[11px] leading-relaxed text-ink/55">
              Al enviar, autorizas a BJ Servicios Informáticos SpA a usar estos datos sólo para
              responder tu solicitud. Puedes pedir acceso o eliminación desde{" "}
              <a href="/privacidad#derechos-arco" className="font-semibold underline">
                tus derechos
              </a>
              .
            </p>
            {error && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-xl border-2 border-ink bg-coral/20 px-3 py-2 text-xs font-semibold"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                {error}
              </p>
            )}
            {sent && (
              <p
                role="status"
                className="flex items-start gap-2 rounded-xl border-2 border-ink bg-lime/40 px-3 py-2 text-xs font-semibold"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                Recibimos tu mensaje. Te responderemos por correo.
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-ink bg-lime px-4 py-3 font-display text-sm font-bold shadow-[3px_3px_0_0_var(--color-ink)]"
            >
              <Send className={`size-4 ${busy ? "animate-pulse" : ""}`} />
              {busy ? "Enviando…" : "Enviar mensaje"}
            </button>
          </div>
        </form>
      </div>
    </PublicPage>
  );
}
