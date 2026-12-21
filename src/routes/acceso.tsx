import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { canjearAcceso, irASucursal } from "@/lib/saas";

export const Route = createFileRoute("/acceso")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Activar acceso del restaurante · BJresto" },
      {
        name: "description",
        content:
          "Activa el acceso de tu restaurante con el correo y la clave que te entregó el equipo del sistema.",
      },
      { property: "og:title", content: "Activar acceso del restaurante · BJresto" },
      {
        property: "og:description",
        content: "Primer ingreso del restaurante con las credenciales entregadas.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AccesoPage,
});

const input = "mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2.5 text-sm";

function AccesoPage() {
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const email = correo.trim().toLowerCase();

      // Si ya hay sesión abierta con ese mismo correo, no hace falta entrar
      // de nuevo: se activa el acceso directamente.
      const sesion = await supabase.auth.getSession();
      const yaDentro = sesion.data.session?.user?.email?.toLowerCase() === email;

      if (!yaDentro) {
        if (sesion.data.session) await supabase.auth.signOut();
        // Si ya tiene cuenta entra; si es su primera vez, se crea con esa clave.
        const entrada = await supabase.auth.signInWithPassword({ email, password: clave });
        if (entrada.error) {
          const alta = await supabase.auth.signUp({ email, password: clave });
          if (alta.error) {
            // La cuenta ya existe con otra contraseña (por ejemplo, porque se
            // generó una clave nueva después del primer ingreso).
            throw new Error(
              "Esta cuenta ya existe con otra contraseña. Entra en “Ingresar” con tu contraseña (o recupérala) y vuelve a abrir este enlace.",
            );
          }
          if (!alta.data.session) {
            const reintento = await supabase.auth.signInWithPassword({ email, password: clave });
            if (reintento.error)
              throw new Error("Tu cuenta quedó creada: confirma tu correo y vuelve a entrar");
          }
        }
      }

      const local = await canjearAcceso(clave);
      if (!local) throw new Error("No encontramos el restaurante de esta credencial");
      toast.success(`Bienvenido a ${local.nombre}`);
      // Recarga completa para no arrastrar datos del local anterior.
      irASucursal({ slug: local.slug, nombre: local.nombre }, "/");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No pudimos activar el acceso");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-6 text-ink">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm rounded-3xl border-2 border-ink bg-card p-7 shadow-[6px_6px_0_0_var(--color-ink)]"
      >
        <h1 className="flex items-center gap-2 font-display text-2xl font-semibold">
          <KeyRound className="size-5" aria-hidden /> Activar tu acceso
        </h1>
        <p className="mt-1 text-sm text-ink/60">
          Usa el correo y la clave que te entregamos. Quedarás dentro de tu propio restaurante.
        </p>

        <label
          htmlFor="acceso-correo"
          className="mt-6 block text-xs font-semibold uppercase tracking-wide text-ink/60"
        >
          Correo
        </label>
        <input
          id="acceso-correo"
          type="email"
          required
          autoComplete="email"
          className={input}
          value={correo}
          disabled={busy}
          onChange={(e) => setCorreo(e.target.value)}
          placeholder="restaurante@correo.cl"
        />

        <label
          htmlFor="acceso-clave"
          className="mt-4 block text-xs font-semibold uppercase tracking-wide text-ink/60"
        >
          Clave entregada
        </label>
        <input
          id="acceso-clave"
          type="text"
          required
          className={`${input} font-mono`}
          value={clave}
          disabled={busy}
          onChange={(e) => setClave(e.target.value)}
          placeholder="XXXX-XXXX-XXXX"
        />

        <button
          type="submit"
          disabled={busy}
          className="mt-6 w-full rounded-xl border-2 border-ink bg-butter px-4 py-2.5 text-sm font-semibold disabled:opacity-60"
        >
          {busy ? (
            <>
              <Loader2 className="mr-1 inline size-4 animate-spin" /> Activando…
            </>
          ) : (
            "Entrar a mi restaurante"
          )}
        </button>
        <p className="mt-4 text-center text-xs">
          <Link to="/presentacion" className="font-semibold underline underline-offset-2">
            ← Ir al inicio
          </Link>
        </p>
      </form>
    </main>
  );
}
