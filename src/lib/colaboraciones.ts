import { supabase } from "@/integrations/supabase/client";

export type ColaboracionEstado =
  "pendiente" | "contactado" | "en_proceso" | "cerrado" | "descartado";

export interface Colaboracion {
  id: string;
  nombre: string;
  email: string;
  mensaje: string;
  estado: ColaboracionEstado;
  creado: string;
  actualizado: string;
}

export interface AuditoriaWeb {
  id: string;
  url: string;
  estado: "completada" | "con_alertas" | "fallida";
  puntuacion: number;
  hallazgos: Array<{ clave: string; titulo: string; ok: boolean; detalle: string }>;
  creado: string;
  actualizado: string;
}

export async function solicitarColaboracion(input: {
  nombre: string;
  email: string;
  mensaje: string;
}): Promise<Pick<Colaboracion, "id" | "nombre" | "email" | "estado">> {
  const { data, error } = await supabase.rpc("saas_colaboracion_solicitar", {
    p_nombre: input.nombre.trim(),
    p_email: input.email.trim(),
    p_mensaje: input.mensaje.trim(),
  });
  if (error) throw new Error(error.message);
  const fila = (
    data as Array<Pick<Colaboracion, "id" | "nombre" | "email" | "estado">> | null
  )?.[0];
  if (!fila) throw new Error("No pudimos registrar tu propuesta. Inténtalo de nuevo.");
  return fila;
}

export async function fetchColaboraciones(): Promise<Colaboracion[]> {
  const { data, error } = await supabase.rpc("saas_colaboraciones_listar");
  if (error) throw new Error(error.message);
  return (data as Colaboracion[] | null) ?? [];
}

export async function actualizarColaboracionEstado(
  id: string,
  estado: ColaboracionEstado,
): Promise<void> {
  const { error } = await supabase.rpc("saas_colaboracion_estado", { p_id: id, p_estado: estado });
  if (error) throw new Error(error.message);
}

export async function fetchAuditoriasWeb(): Promise<AuditoriaWeb[]> {
  const { data, error } = await supabase.rpc("saas_auditorias_web_listar");
  if (error) throw new Error(error.message);
  return (data as AuditoriaWeb[] | null) ?? [];
}

export async function guardarAuditoriaWeb(auditoria: {
  url: string;
  estado: AuditoriaWeb["estado"];
  puntuacion: number;
  hallazgos: AuditoriaWeb["hallazgos"];
}): Promise<string> {
  const { data, error } = await supabase.rpc("saas_auditoria_web_guardar", {
    p_url: auditoria.url,
    p_estado: auditoria.estado,
    p_puntuacion: auditoria.puntuacion,
    p_hallazgos: auditoria.hallazgos,
  });
  if (error) throw new Error(error.message);
  return data as string;
}
