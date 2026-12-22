import { createFileRoute, Link } from "@tanstack/react-router";
import { Cookie, LockKeyhole, Mail, ShieldCheck, Trash2 } from "lucide-react";
import { BJRESTO_SAAS_WORDMARK_URL } from "@/components/brand-assets";
import { PublicPage } from "@/components/public/PublicSite";

const pageTitle = "Privacidad, cookies y datos personales · BJresto";
const pageDescription =
  "Política de privacidad, cookies, seguridad y derechos de eliminación de datos de BJresto.";
const socialImage = `https://bjresto.com${BJRESTO_SAAS_WORDMARK_URL}`;

export const Route = createFileRoute("/privacidad")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: pageTitle },
      {
        name: "description",
        content: pageDescription,
      },
      { property: "og:title", content: pageTitle },
      { property: "og:description", content: pageDescription },
      { property: "og:url", content: "https://bjresto.com/privacidad" },
      { property: "og:site_name", content: "BJresto" },
      { property: "og:image", content: socialImage },
      { property: "og:image:alt", content: "Logo de BJresto" },
      { name: "twitter:title", content: pageTitle },
      { name: "twitter:description", content: pageDescription },
      { name: "twitter:image", content: socialImage },
      { name: "twitter:image:alt", content: "Logo de BJresto" },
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
        <header className="max-w-3xl space-y-3">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-ink/50">
            Transparencia y control
          </p>
          <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">
            Privacidad, cookies y datos personales
          </h1>
          <p className="text-sm leading-relaxed text-ink/65">
            Última actualización: 20 de diciembre de 2026. Esta política explica cómo BJ Servicios
            Informáticos SpA opera BJresto y cómo puedes ejercer tus derechos.
          </p>
        </header>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            {
              Icon: ShieldCheck,
              title: "Uso limitado",
              text: "Tratamos sólo los datos necesarios para operar, atender y proteger el servicio.",
            },
            {
              Icon: Cookie,
              title: "Cookies claras",
              text: "La analítica opcional se carga sólo después de aceptar el consentimiento.",
            },
            {
              Icon: LockKeyhole,
              title: "Acceso protegido",
              text: "RLS, separación por sucursal y controles de seguridad protegen los datos operativos.",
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
          <h2>Quién es responsable</h2>
          <p>
            <strong>BJ Servicios Informáticos SpA</strong> desarrolla y distribuye BJresto. En la
            operación de cada restaurante, el local define qué datos solicita y puede actuar como
            responsable del tratamiento de sus clientes y colaboradores. BJresto actúa como
            proveedor tecnológico según el servicio contratado.
          </p>
          <h2>Datos que podemos tratar</h2>
          <p>
            Podemos tratar datos de contacto enviados en demos o formularios, datos técnicos mínimos
            del navegador, preferencias de cookies y datos operativos necesarios para cartas,
            reservas, pedidos, fidelización y soporte. Los formularios deben solicitar sólo lo
            necesario para la finalidad informada.
          </p>
          <h2>Finalidades y base</h2>
          <p>
            Usamos los datos para responder solicitudes, prestar el servicio, mantener la seguridad,
            gestionar accesos, atender reservas, operar beneficios cuando el cliente los acepta y
            generar métricas agregadas. No vendemos datos personales ni usamos la carta pública para
            perfilar publicidad.
          </p>
          <h2 id="cookies">Política de cookies</h2>
          <p>
            La cookie o almacenamiento esencial guarda la elección sobre este aviso. La analítica
            opcional sólo se carga después de seleccionar “Aceptar”. Puedes cambiar tu decisión
            desde el botón de cookies visible en las páginas públicas o borrar el almacenamiento del
            navegador. No usamos cookies de publicidad comportamental.
          </p>
          <h2>Seguridad y resguardo</h2>
          <p>
            Aplicamos HTTPS, control de roles, separación por sucursal, minimización, restricciones
            RLS, registro de eventos y revisión de accesos. Los proveedores de infraestructura
            reciben sólo los datos necesarios para entregar el servicio. Los datos de prueba deben
            ser ficticios.
          </p>
          <p>
            Esta política considera la Ley 21.719 sobre protección y tratamiento de datos personales
            en Chile. La ciberseguridad se gestiona con controles técnicos y organizativos
            compatibles con la Ley 21.663, que establece el marco de ciberseguridad e
            infraestructura crítica. La numeración 21.719 corresponde a protección de datos, no a la
            ley marco de ciberseguridad.
          </p>
          <h2 id="derechos-arco">Derechos de acceso, rectificación, oposición y eliminación</h2>
          <p>
            Puedes solicitar acceso a tus datos, rectificación, oposición a un tratamiento,
            portabilidad cuando corresponda o eliminación. En Chile, estos derechos se gestionarán
            conforme a la Ley 21.719 y a las obligaciones legales aplicables. Para verificar
            identidad, podemos pedir antecedentes razonables y responderemos por el canal de
            contacto disponible.
          </p>
          <p className="not-prose flex items-start gap-2 rounded-xl border-2 border-ink bg-butter/40 p-3 text-xs leading-relaxed">
            <Trash2 className="mt-0.5 size-4 shrink-0" />
            <span>
              Para pedir eliminación, escribe a{" "}
              <a href="mailto:privacidad@bjresto.cl" className="font-bold underline">
                privacidad@bjresto.cl
              </a>{" "}
              e indica nombre, correo o teléfono usado, restaurante relacionado y la acción
              solicitada. También puedes usar el{" "}
              <Link to="/contacto" className="font-bold underline">
                formulario de contacto
              </Link>
              .
            </span>
          </p>
          <h2>Conservación y eliminación automática</h2>
          <p>
            Conservamos los datos mientras sean necesarios para la finalidad, seguridad, soporte u
            obligaciones legales. Los restaurantes archivados se mantienen en una ventana de
            recuperación de 30 días. Cumplido ese plazo, el proceso programado elimina los datos
            operativos asociados, salvo registros que una obligación legal exija conservar o que
            deban anonimizarse.
          </p>
          <h2>Proveedores y transferencias</h2>
          <p>
            BJresto puede utilizar alojamiento, base de datos, correo, mensajería y analítica
            configurados para el servicio. Cada proveedor debe tratar la información según su
            función y bajo medidas razonables de seguridad.
          </p>
          <h2>Contacto</h2>
          <p>
            Para consultas de privacidad escribe a{" "}
            <a href="mailto:privacidad@bjresto.cl" className="font-semibold underline">
              <Mail className="mr-1 inline size-3.5" aria-hidden />
              privacidad@bjresto.cl
            </a>
            . Para solicitudes comerciales usa{" "}
            <Link to="/contacto" className="font-semibold underline">
              Contacto
            </Link>
            . También puedes revisar los{" "}
            <Link to="/terminos" className="font-semibold underline">
              Términos y condiciones
            </Link>
            .
          </p>
        </article>
      </div>
    </PublicPage>
  );
}
