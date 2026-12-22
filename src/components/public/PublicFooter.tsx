import { Building2, Mail, Store } from "lucide-react";
import { Link } from "@tanstack/react-router";

const productLinks = [
  ["Presentación", "/presentacion"],
  ["El producto", "/elproducto"],
  ["Tu marca", "/tumarca"],
  ["Cómo funciona", "/como-funciona"],
  ["La diferencia", "/diferencia"],
  ["Preguntas frecuentes", "/preguntasfrecuentes"],
  ["Solicitar demo", "/demo"],
] as const;

const companyLinks = [
  ["Quiénes somos", "/acerca-de"],
  ["Contacto", "/contacto"],
  ["Trabaja con nosotros", "/trabaja-con-nosotros"],
  ["Agradecimientos", "/agradecimientos"],
  ["Para agentes de IA", "/para-agentes"],
] as const;

const legalLinks = [
  ["Privacidad", "/privacidad"],
  ["Términos", "/terminos"],
  ["Eliminar mis datos", "/privacidad#derechos-arco"],
] as const;

function FooterLinks({ links }: { links: readonly (readonly [string, string])[] }) {
  return links.map(([label, href]) =>
    href.startsWith("/") ? (
      <Link
        key={href}
        to={href as never}
        className="hover:text-ink hover:underline underline-offset-2"
      >
        {label}
      </Link>
    ) : null,
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t-2 border-ink/10 bg-card px-5 py-10 sm:px-8 sm:py-12">
      <div className="mx-auto grid max-w-7xl gap-9 text-xs text-ink/65 md:grid-cols-[1.3fr_1fr_1fr_1fr]">
        <div>
          <Link
            to="/presentacion"
            className="flex items-center gap-2 font-display text-base font-bold text-ink"
          >
            <Store className="size-4" aria-hidden /> BJresto
          </Link>
          <p className="mt-3 max-w-xs leading-relaxed">
            Operación simple para restaurantes, cafés y bares. Una sola plataforma para carta,
            pedidos, cocina, caja, inventario y marca.
          </p>
          <a
            href="https://informaticabj.app"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex items-center gap-2 font-semibold text-ink hover:underline"
          >
            <Building2 className="size-3.5" aria-hidden /> BJ Servicios Informáticos SpA
          </a>
        </div>
        <nav className="grid content-start gap-2" aria-label="Producto BJresto">
          <strong className="mb-1 text-[10px] uppercase tracking-[0.18em] text-ink">
            Producto
          </strong>
          <FooterLinks links={productLinks} />
        </nav>
        <nav className="grid content-start gap-2" aria-label="Empresa y soporte">
          <strong className="mb-1 text-[10px] uppercase tracking-[0.18em] text-ink">
            Empresa y soporte
          </strong>
          <FooterLinks links={companyLinks} />
          <a
            href="mailto:contacto@informaticabj.app"
            className="inline-flex items-center gap-1 hover:text-ink hover:underline"
          >
            <Mail className="size-3.5" aria-hidden /> contacto@informaticabj.app
          </a>
          <a
            href="mailto:ventas@informaticabj.app"
            className="inline-flex items-center gap-1 hover:text-ink hover:underline"
          >
            <Mail className="size-3.5" aria-hidden /> ventas@informaticabj.app
          </a>
        </nav>
        <nav className="grid content-start gap-2" aria-label="Legal y datos">
          <strong className="mb-1 text-[10px] uppercase tracking-[0.18em] text-ink">
            Legal y datos
          </strong>
          <FooterLinks links={legalLinks} />
        </nav>
      </div>
    </footer>
  );
}
