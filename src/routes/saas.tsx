import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * El panel del servicio vive en `/equipo`, pero la documentación, los avisos y
 * los enlaces internos hablan de `/saas`. Sin esta ruta, quien escribe /saas
 * ve un 404. Aquí sólo redirigimos: no hay panel duplicado.
 */
export const Route = createFileRoute("/saas")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  beforeLoad: () => {
    throw redirect({ to: "/equipo" });
  },
});
