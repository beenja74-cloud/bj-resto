import { MessageCircle } from "lucide-react";

/* ================================================================
 * Soporte por WhatsApp · opcional
 * Un solo lugar donde vive el número del equipo BJresto, para que
 * cualquier página pueda ofrecer ayuda sin repetir el enlace.
 * ============================================================== */

/** Número del equipo en formato internacional, sólo dígitos. */
export const SOPORTE_WHATSAPP = "56941228089";

/** Cómo se muestra el número a las personas. */
export const SOPORTE_WHATSAPP_VISIBLE = "+56 9 4122 8089";

/** Arma el enlace de WhatsApp con un mensaje ya escrito. */
export function whatsappUrl(mensaje: string): string {
  return `https://wa.me/${SOPORTE_WHATSAPP}?text=${encodeURIComponent(mensaje)}`;
}

/** Botón flotante discreto: acompaña toda la página sin tapar el contenido. */
export function WhatsAppFlotante({
  mensaje = "Hola, estoy viendo BJresto y quiero más información.",
  etiqueta = "Soporte",
}: {
  mensaje?: string;
  etiqueta?: string;
}) {
  return (
    <a
      href={whatsappUrl(mensaje)}
      target="_blank"
      rel="noreferrer"
      aria-label={`Escribir por WhatsApp a ${SOPORTE_WHATSAPP_VISIBLE}`}
      data-bjresto-whatsapp="true"
      style={{ bottom: "var(--bjresto-whatsapp-bottom, calc(1rem + env(safe-area-inset-bottom)))" }}
      className="fixed left-4 z-40 inline-flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full border-2 border-ink bg-lime px-4 py-3 font-display text-sm font-bold text-lime-foreground shadow-[4px_4px_0_0_var(--color-ink)] transition-transform hover:-translate-y-px active:translate-y-0.5 sm:left-6"
    >
      <MessageCircle className="size-5" aria-hidden />
      <span className="hidden sm:inline">{etiqueta}</span>
    </a>
  );
}

/** Tarjeta de ayuda para insertar dentro del contenido. */
export function WhatsAppTarjeta({
  titulo = "¿Prefieres que te acompañemos?",
  texto = "Escríbenos por WhatsApp y resolvemos tus dudas o te mostramos el sistema.",
  mensaje = "Hola, quiero más información sobre BJresto.",
  cta = "Hablar por WhatsApp",
}: {
  titulo?: string;
  texto?: string;
  mensaje?: string;
  cta?: string;
}) {
  return (
    <div className="rounded-2xl border-2 border-ink bg-card p-4 shadow-[3px_3px_0_0_var(--color-ink)]">
      <p className="font-display text-sm font-bold">{titulo}</p>
      <p className="mt-1 text-xs text-ink/65">{texto}</p>
      <a
        href={whatsappUrl(mensaje)}
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-lime px-3 py-2 text-xs font-bold text-lime-foreground transition-transform hover:-translate-y-px"
      >
        <MessageCircle className="size-4" aria-hidden />
        {cta}
      </a>
      <p className="mt-2 text-[11px] text-ink/50">{SOPORTE_WHATSAPP_VISIBLE} · es opcional</p>
    </div>
  );
}
