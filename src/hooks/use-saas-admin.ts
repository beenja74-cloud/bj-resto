import { useEffect, useState } from "react";
import { esSuperadminSaas } from "@/lib/saas";
import { useAuth } from "@/lib/auth-context";

/**
 * ¿Quien está usando la app es el dueño del software (súper administrador)?
 *
 * La respuesta se pregunta una sola vez por pestaña y se guarda en memoria:
 * la usan varias pantallas y no tiene sentido consultarla en cada una. Nunca
 * abre permisos por sí sola — sólo enciende el aviso y el atajo al panel
 * general; los permisos reales los decide la base.
 */
let cache: { userId: string; value: boolean } | null = null;
let enVuelo: { userId: string; promise: Promise<boolean> } | null = null;

export function useSaasAdmin(): boolean {
  const { session, loading } = useAuth();
  const userId = session?.id ?? null;
  const [es, setEs] = useState<boolean>(userId && cache?.userId === userId ? cache.value : false);

  useEffect(() => {
    if (loading || !userId) {
      setEs(false);
      return;
    }
    if (cache?.userId === userId) {
      setEs(cache.value);
      return;
    }
    let alive = true;
    if (!enVuelo || enVuelo.userId !== userId) {
      enVuelo = {
        userId,
        promise: esSuperadminSaas().then((r) => {
          cache = { userId, value: r };
          if (enVuelo?.userId === userId) enVuelo = null;
          return r;
        }),
      };
    }
    void enVuelo.promise.then((r) => {
      if (alive) setEs(r);
    });
    return () => {
      alive = false;
    };
  }, [loading, userId]);

  return es;
}

/** Olvida la respuesta guardada (al cerrar sesión, por ejemplo). */
export function olvidarSaasAdmin(): void {
  cache = null;
  enVuelo = null;
}
