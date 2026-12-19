import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { LocalAgenda } from "@/components/public/LocalAgenda";
import { CartaView } from "@/components/pos/CartaView";
import { fetchSucursalesPublicas, type SucursalPublica } from "@/lib/saas";
import { fijarFuentesLocal, useMarcaGlobal } from "@/lib/use-marca";
import { fuenteOpcional } from "@/lib/marca";
import { SeasonalBanner } from "@/components/public/SeasonalBanner";

/**
 * Carta pública de UN local. La usan `/carta/<local>` (dirección nueva y
 * amigable) y `/c/<local>` (la de siempre, para los QR ya impresos).
 */
export function CartaPublicaSucursal({ sucursal }: { sucursal: string }) {
  const [locales, setLocales] = useState<SucursalPublica[] | null>(null);

  useEffect(() => {
    let alive = true;
    // Si la consulta falla o tarda demasiado, mostramos el aviso en vez de
    // quedarnos cargando para siempre.
    const timeout = new Promise<SucursalPublica[]>((resolve) =>
      setTimeout(() => resolve([]), 10000),
    );
    void Promise.race([fetchSucursalesPublicas(), timeout])
      .catch(() => [] as SucursalPublica[])
      .then((r) => {
        if (alive) setLocales(r ?? []);
      });
    return () => {
      alive = false;
    };
  }, []);

  const local = locales?.find((l) => l.slug === sucursal) ?? null;

  // Letras propias del restaurante: mandan en su carta. Si no eligió ninguna,
  // se usan las del servicio.
  const titulos = fuenteOpcional(local?.fuente_titulos);
  const texto = fuenteOpcional(local?.fuente_texto);
  useEffect(() => {
    fijarFuentesLocal(titulos || texto ? { titulos, texto } : null);
    return () => fijarFuentesLocal(null);
  }, [titulos, texto]);
  useMarcaGlobal("carta", { titulos, texto });
  // Una ruta con slug siempre debe resolver a un local público. Nunca hacemos
  // fallback a la carta genérica: eso podría mostrar datos de otra sucursal.
  const desconocida = locales !== null && !local;

  if (desconocida) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas px-6 text-center text-ink">
        <div className="max-w-sm space-y-2">
          <h1 className="font-display text-xl font-bold">No encontramos este local</h1>
          <p className="text-sm text-ink/60">
            Revisa el código QR o pídele al garzón el enlace de la carta.
          </p>
          <p className="pt-2 text-xs font-semibold text-ink/55">
            Pídele al local un enlace actualizado.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        className={`flex items-center justify-between gap-3 border-b-2 border-ink bg-canvas px-4 py-2 text-[11px] font-semibold text-ink sm:px-6 ${sucursal === "bdm-lounge" ? "carta-bdm-topbar" : ""}`}
      >
        <span aria-hidden />
        <Link
          to="/restaurante/$sucursal"
          params={{ sucursal }}
          className="font-bold text-ink underline underline-offset-2"
        >
          Volver al local
        </Link>
      </div>
      {local && sucursal !== "bdm-lounge" && (
        <div className="border-b-2 border-ink bg-card px-3 py-1.5 text-center text-[11px] font-semibold text-ink sm:px-6">
          {local.restaurante} · {local.nombre}
        </div>
      )}
      {sucursal !== "bdm-lounge" && <SeasonalBanner surface="carta" slug={sucursal} compact />}
      {local && sucursal !== "bdm-lounge" && (
        <LocalAgenda key={sucursal} slug={sucursal} compact />
      )}
      <CartaView sucursal={sucursal} />
      {sucursal === "bdm-lounge" && <SeasonalBanner surface="carta" slug={sucursal} compact />}
      {local && sucursal === "bdm-lounge" && (
        <LocalAgenda key={sucursal} slug={sucursal} compact />
      )}
    </>
  );
}
