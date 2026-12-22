import { useState } from "react";
import { LEGACY_CORPORATE_LOGO_URL } from "@/components/brand-assets";
import { useMarca } from "@/lib/use-marca";

/**
 * Logo configurable para accesos y operación con contexto de sucursal.
 * Si no hay marca configurada, conserva el fallback corporativo legado.
 * Las páginas públicas de producto BJresto deben usar sus assets propios.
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

  const logoUrl = marca.logoUrl || LEGACY_CORPORATE_LOGO_URL;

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
    <img
      src={LEGACY_CORPORATE_LOGO_URL}
      alt={alt}
      className={`shrink-0 rounded-xl border-2 border-ink bg-card object-contain ${className}`}
    />
  );
}
