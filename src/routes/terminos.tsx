import { createFileRoute } from "@tanstack/react-router";
import { BJRESTO_SAAS_WORDMARK_URL } from "@/components/brand-assets";
import { PublicPage } from "@/components/public/PublicSite";

const pageTitle = "Términos y condiciones · BJresto";
const pageDescription = "Términos de uso de BJresto para restaurantes, equipos y visitantes.";
const socialImage = `https://bjresto.com${BJRESTO_SAAS_WORDMARK_URL}`;

export const Route = createFileRoute("/terminos")({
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
      {
        property: "og:description",
        content: pageDescription,
      },
      { property: "og:url", content: "https://bjresto.com/terminos" },
      { property: "og:site_name", content: "BJresto" },
      { property: "og:image", content: socialImage },
      { property: "og:image:alt", content: "Logo de BJresto" },
      { name: "twitter:title", content: pageTitle },
      { name: "twitter:description", content: pageDescription },
      { name: "twitter:image", content: socialImage },
      { name: "twitter:image:alt", content: "Logo de BJresto" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "/terminos" }],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <PublicPage>
      <article className="prose prose-sm max-w-none text-ink/80">
        <p className="not-prose text-xs font-bold uppercase tracking-[0.18em] text-ink/50">
          Condiciones de uso
        </p>
        <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">
          Términos y condiciones
        </h1>
        <p>
          Última actualización: 12 de septiembre de 2026. Al usar BJresto aceptas estas condiciones
          junto con la{" "}
          <a href="/privacidad" className="font-semibold underline">
            Política de privacidad
          </a>
          .
        </p>
        <h2>1. Servicio</h2>
        <p>
          BJresto ofrece herramientas para carta digital, mesas, pedidos, cocina, caja, inventario y
          reportes. Algunas funciones dependen de la configuración del restaurante, la conexión,
          dispositivos compatibles y servicios de terceros.
        </p>
        <h2>2. Titularidad del software</h2>
        <p>
          El software BJresto fue desarrollado, es propiedad y es distribuido legalmente por
          <strong> BJ Servicios Informáticos SpA</strong>, sin perjuicio de las licencias de código
          abierto o servicios de terceros aplicables a sus respectivos componentes. Se concede al
          cliente un derecho de uso limitado, no exclusivo y no transferible durante la relación de
          servicio; no se transfiere la propiedad intelectual del software.
        </p>
        <h2>3. Cuentas y accesos</h2>
        <p>
          El restaurante es responsable de entregar accesos sólo a personas autorizadas, mantener
          sus PIN y contraseñas en reserva, revisar sus roles y cerrar las sesiones en dispositivos
          compartidos. No debes intentar acceder a otra cuenta o sucursal.
        </p>
        <h2>4. Datos y contenido</h2>
        <p>
          El restaurante conserva la responsabilidad sobre nombres, precios, imágenes, alérgenos,
          impuestos, propinas, promociones y demás información publicada. Debe contar con permisos
          para usar imágenes, marcas y datos de su equipo o clientes.
        </p>
        <h2>5. Uso aceptable y prohibiciones</h2>
        <p>
          No está permitido usar el servicio para actividades ilegales, fraude, suplantación, cargas
          maliciosas, extracción abusiva de datos, vulneración de seguridad o publicación de
          contenido que infrinja derechos de terceros.
        </p>
        <h2>6. Responsabilidad del cliente y límites del servicio</h2>
        <p>
          El cliente debe revisar sus configuraciones, precios, impuestos, propinas, inventario,
          disponibilidad, permisos y cierres antes de operar. BJ Servicios Informáticos SpA no es
          responsable por el mal uso de BJresto, credenciales compartidas, información incorrecta,
          decisiones comerciales o legales del cliente, incumplimientos sanitarios o tributarios,
          pérdidas derivadas de proveedores externos ni daños causados por una configuración que el
          cliente mantuvo o modificó incorrectamente, dentro de los límites permitidos por la ley.
        </p>
        <p>
          BJresto no es un sistema de asesoría legal, contable, tributaria, laboral, sanitaria ni
          financiera. Sus reportes son herramientas de apoyo y deben ser revisados por el
          responsable del restaurante. Ninguna demo, recomendación o mensaje del equipo constituye
          una garantía de resultados comerciales.
        </p>
        <h2>7. Disponibilidad y cambios</h2>
        <p>
          Trabajamos para mantener el servicio disponible, pero pueden existir mantenimientos,
          fallos de conectividad, límites de proveedores o funciones en evolución. Podemos
          actualizar estas condiciones informando cambios relevantes en esta página.
        </p>
        <h2>8. Contacto</h2>
        <p>
          Para preguntas sobre estas condiciones, escribe a{" "}
          <a href="mailto:hola@bjresto.cl" className="font-semibold underline">
            hola@bjresto.cl
          </a>
          . Estas condiciones son una base informativa y deben revisarse con asesoría legal local
          cuando corresponda.
        </p>
      </article>
    </PublicPage>
  );
}
