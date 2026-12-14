/* ============================================================
 * Estilo visual global del servicio.
 *
 * Lo elige el equipo dueño del software desde su panel y queda guardado en
 * una sola fila de la base (`saas_estilo`). Todos los restaurantes lo leen al
 * abrir, así el cambio se aplica solo en cada local.
 *
 * Siempre hay copia en el navegador para abrir al instante y sin internet.
 * ========================================================== */

import { supabase } from "@/integrations/supabase/client";
import type { Skin } from "@/lib/use-skin";

export type Modo = "light" | "dark";

export interface EstiloGlobal {
  skin: Skin | null;
  modo: Modo | null;
}

function esSkin(value: unknown): value is Skin {
  return (
    value === "neobrutal" || value === "glass" || value === "spatial" || value === "skeuo-tech"
  );
}

function esModo(value: unknown): value is Modo {
  return value === "light" || value === "dark";
}

/** Lee el estilo elegido por el equipo dueño. Nunca lanza. */
export async function fetchEstiloGlobal(): Promise<EstiloGlobal> {
  try {
    const { data, error } = await supabase
      .from("saas_estilo")
      .select("app_skin, modo")
      .limit(1)
      .maybeSingle();
    if (error || !data) return { skin: null, modo: null };
    const row = data as Record<string, unknown>;
    return {
      skin: esSkin(row["app_skin"]) ? row["app_skin"] : null,
      modo: esModo(row["modo"]) ? row["modo"] : null,
    };
  } catch {
    return { skin: null, modo: null };
  }
}

/**
 * Guarda el estilo para todo el servicio. Devuelve `true` si la base lo
 * aceptó; sólo el equipo dueño tiene permiso, para el resto el cambio queda
 * únicamente en su pantalla.
 */
export async function guardarEstiloGlobal(patch: { skin?: Skin; modo?: Modo }): Promise<boolean> {
  const row: Record<string, unknown> = { id: true };
  if (patch.skin) row["app_skin"] = patch.skin;
  if (patch.modo) row["modo"] = patch.modo;
  if (Object.keys(row).length === 1) return true;
  try {
    const { error } = await supabase.from("saas_estilo").upsert(row, { onConflict: "id" });
    return !error;
  } catch {
    return false;
  }
}
