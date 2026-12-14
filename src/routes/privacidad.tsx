import { createFileRoute, Link } from "@tanstack/react-router";
import { Cookie, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { PublicPage } from "@/components/public/PublicSite";

export const Route = createFileRoute("/privacidad")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Política de privacidad · BJresto" },
      {
        name: "description",
        content: "Cómo BJresto usa, protege y conserva los datos de restaurantes y clientes.",
      },
      { property: "og:title", content: "Política de privacidad · BJresto" },
      {
        property: "og:description",
        content: "Información clara sobre datos, cookies, analítica y derechos.",
      },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "/privacidad" }],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <PublicPage>
      <div className="space-y-8">
        <header className="max-w-2xl space-y-3">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-ink/50">Transparencia</p>
          <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">
            Política de privacidad
          </h1>
          <p className="text-sm leading-relaxed text-ink/65">
            Última actualización: 12 de septiembre de 2026. Esta página explica el uso de datos en
            la carta pública, la demo y los paneles de BJresto.
          </p>
        </header>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            {
              Icon: ShieldCheck,
              title: "Uso limitado",
              text: "Sólo usamos los datos necesarios para operar, atender y mejorar el servicio.",
            },
            {
              Icon: Cookie,
              title: "Cookies claras",
              text: "La analítica no se activa sin consentimiento en páginas para clientes.",
            },
            {
              Icon: LockKeyhole,
              title: "Acceso protegido",
              text: "Los paneles y credenciales operativas se mantienen separados de la carta pública.",
            },
          ].map(({ Icon, title, text }) => (
            <div key={title} className="rounded-2xl border-2 border-ink bg-card p-4">
              <Icon className="size-5" aria-hidden />
              <h2 className="mt-3 font-display font-bold">{title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-ink/60">{text}</p>
            </div>
          ))}
        </div>
        <article className="prose prose-sm max-w-none text-ink/80">
          <h2>Qué datos podemos tratar</h2>
          <p>
            En la carta pública podemos recibir datos técnicos mínimos del navegador, preferencias
            de cookies y, si el restaurante habilita pedidos, la información necesaria para
            identificar la mesa o el pedido. En una solicitud de demo podemos recibir nombre,
            restaurante, WhatsApp, correo y datos de operación entregados voluntariamente.
          </p>
          <h2>Para qué los usamos</h2>
          <p>
            Usamos la información para prestar el servicio, responder solicitudes, mantener la
            seguridad, resolver incidentes y generar métricas agregadas. No vendemos datos
            personales ni usamos la carta pública para perfilar publicidad.
          </p>
          <h2>Cookies y analítica</h2>
          <p>
            La cookie esencial guarda tu elección sobre este aviso. La analítica opcional sólo se
            carga después de aceptar y queda preparada mediante variables de configuración del
            sitio; si no existe una configuración válida, no se carga ningún proveedor externo.
          </p>
          <h2>Conservación y derechos</h2>
          <p>
            Conservamos la información mientras sea necesaria para la relación, obligaciones legales
            o seguridad. Puedes pedir acceso, corrección, eliminación o información sobre el
            tratamiento escribiendo a{" "}
            <a href="mailto:hola@bjresto.cl" className="font-semibold underline">
              <Mail className="mr-1 inline size-3.5" aria-hidden />
              hola@bjresto.cl
            </a>
            .
          </p>
          <h2>Encargados y proveedores</h2>
          <p>
            El servicio puede apoyarse en proveedores de alojamiento, base de datos, correo,
            mensajería y analítica configurados por el operador. Se procura que cada proveedor trate
            sólo lo necesario y bajo controles razonables de seguridad.
          </p>
          <h2>Uso responsable y titularidad</h2>
          <p>
            <strong>BJ Servicios Informáticos SpA</strong> es la titular, desarrolladora y
            distribuidora legal del software BJresto, salvo los componentes de terceros sujetos a
            sus propias licencias. El restaurante y cada usuario autorizado son responsables de la
            información que cargan, de sus decisiones operativas y del uso que hagan de sus
            credenciales.
          </p>
          <p>
            El software se entrega como una herramienta de apoyo y no reemplaza obligaciones
            legales, tributarias, sanitarias, laborales, contables ni de protección al consumidor.
            BJ Servicios Informáticos SpA no responde por el mal uso de la aplicación,
            configuraciones incorrectas, datos ingresados por el cliente, ventas no cobradas,
            decisiones tomadas a partir de reportes, interrupciones de terceros o accesos
            compartidos fuera de los controles recomendados, en la medida permitida por la
            legislación aplicable.
          </p>
          <h2>Contacto</h2>
          <p>
            Si tienes una pregunta sobre esta política,{" "}
            <Link to="/trabaja-con-nosotros" className="font-semibold underline">
              escríbenos desde nuestro formulario
            </Link>{" "}
            o usa el correo indicado arriba.
          </p>
        </article>
      </div>
    </PublicPage>
  );
}
