import { useState } from "react";
import { SAAS_LOGO_URL } from "@/components/brand-assets";
import { useMarca } from "@/lib/use-marca";

/**
 * Logo del servicio. Si el equipo dueño cargó una imagen en «Colores y letras»
 * se muestra; si no (o si la imagen falla), quedan las iniciales de siempre.
 */
export function LogoServicio({
  className = "size-10 text-lg",
  iniciales = "BJ",
  alt = "Logo del servicio",
}: {
  className?: string;
  iniciales?: string;
  alt?: string;
}) {
  const marca = useMarca();
  const [falla, setFalla] = useState(false);

  const logoUrl = marca.logoUrl || SAAS_LOGO_URL;

  if (logoUrl && !falla) {
    return (
      <img
        src={logoUrl}
        alt={alt}
        onError={() => setFalla(true)}
        className={`shrink-0 rounded-xl border-2 border-ink bg-card object-contain ${className}`}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-xl border-2 border-ink bg-butter font-display font-bold ${className}`}
    >
      {iniciales}
    </span>
  );
}
