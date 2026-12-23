import { supabase } from "@/integrations/supabase/client";
import { normalizeDemoInput } from "@/lib/demo-validation";
import { crearTicketContinuidadDemo, urlAccesoConContinuidad } from "@/lib/demo-continuidad";

export type DemoEstado =
  | "pendiente"
  | "en_preparacion"
  | "confirmado"
  | "contactado"
  | "convertido"
  | "descartado"
  | "eliminada"
  | "vencida";

/** Solicitud completa: sólo la recibe el equipo del servicio desde /equipo. */
export interface DemoSolicitud {
  id: string;
  nombre: string;
  email: string;
  telefono: string | null;
  negocio: string;
  sucursal: string;
  ciudad: string | null;
  tipo_negocio: string | null;
  mensaje: string | null;
  motivo: string | null;
  restaurante_id: string | null;
  sucursal_id: string | null;
  slug: string | null;
  demo_desde: string | null;
  demo_hasta: string | null;
  estado: DemoEstado;
  acceso_activo: boolean;
  confirmado_at: string | null;
  creado: string;
  actualizado: string;
}

/** Respuesta mínima para quien solicitó una demo; no incluye credenciales. */
export interface DemoSolicitudRecibida {
  id: string;
  nombre: string;
  email: string;
  negocio: string;
  sucursal: string;
  estado: "pendiente";
}

/** Datos efímeros de la confirmación. La clave no se guarda en la base. */
export interface DemoConfirmada {
  id: string;
  correo: string;
  clave: string;
  nombre: string;
  negocio: string;
  sucursal: string;
  telefono: string;
  slug: string;
  demo_desde: string;
  demo_hasta: string;
  estado: "confirmado";
  continuidadToken?: string;
}

export interface DemoResumen {
  pendientes: number;
  en_preparacion: number;
  confirmadas_hoy: number;
  total: number;
}

export interface DemoSolicitudInput {
  nombre: string;
  email: string;
  telefono: string;
  negocio: string;
  sucursal?: string;
  ciudad?: string;
  tipoNegocio?: string;
  mensaje?: string;
  aceptaPrivacidad: boolean;
  honeypot?: string;
}

export async function solicitarDemo(input: DemoSolicitudInput): Promise<DemoSolicitudRecibida> {
  const normalized = normalizeDemoInput(input);
  // Nombre explícito a propósito: el formulario sólo deja una solicitud
  // pendiente. El equipo prepara y activa la demo desde /equipo.
  const { data, error } = await supabase.rpc("saas_demo_solicitar_revision", {
    p_nombre: normalized.nombre,
    p_email: normalized.email,
    p_telefono: normalized.telefono,
    p_negocio: normalized.negocio,
    p_sucursal: normalized.sucursal || "Casa matriz",
    p_ciudad: normalized.ciudad || null,
    p_tipo_negocio: normalized.tipoNegocio || null,
    p_mensaje: normalized.mensaje || null,
    p_acepta_privacidad: normalized.aceptaPrivacidad,
    p_honeypot: normalized.honeypot || null,
  });
  if (error) throw new Error(error.message);
  const fila = (data as DemoSolicitudRecibida[] | null)?.[0];
  if (!fila) throw new Error("No pudimos registrar tu solicitud. Inténtalo de nuevo.");
  return fila;
}

export async function fetchDemoSolicitudes(): Promise<DemoSolicitud[]> {
  const { data, error } = await supabase.rpc("saas_demo_listar");
  if (error) throw new Error(error.message);
  return (data as DemoSolicitud[] | null) ?? [];
}

export async function fetchDemoResumen(): Promise<DemoResumen> {
  const { data, error } = await supabase.rpc("saas_demo_resumen");
  if (error) throw new Error(error.message);
  const resumen = (data as DemoResumen[] | null)?.[0];
  return resumen ?? { pendientes: 0, en_preparacion: 0, confirmadas_hoy: 0, total: 0 };
}

export async function actualizarDemoEstado(
  id: string,
  estado: Exclude<DemoEstado, "confirmado">,
): Promise<void> {
  const { error } = await supabase.rpc("saas_demo_estado", {
    p_id: id,
    p_estado: estado,
  });
  if (error) throw new Error(error.message);
}

export async function rechazarDemo(id: string, motivo: string): Promise<void> {
  const { error } = await supabase.rpc("saas_demo_rechazar", {
    p_id: id,
    p_motivo: motivo.trim(),
  });
  if (error) throw new Error(error.message);
}

/** Oculta una solicitud no provisionada sin borrar el registro de auditoría. */
export async function eliminarDemo(id: string, motivo?: string): Promise<void> {
  const { error } = await supabase.rpc("saas_demo_eliminar", {
    p_id: id,
    p_motivo: motivo?.trim() || null,
  });
  if (error) throw new Error(error.message);
}

/** Provisiona el local y devuelve la clave una única vez para entregar por WhatsApp. */
export async function confirmarDemo(id: string, dias = 7): Promise<DemoConfirmada> {
  const { data, error } = await supabase.rpc("saas_demo_confirmar", {
    p_id: id,
    p_dias: dias,
  });
  if (error) throw new Error(error.message);
  const fila = (data as DemoConfirmada[] | null)?.[0];
  if (!fila) throw new Error("No pudimos confirmar la demo.");
  try {
    fila.continuidadToken = await crearTicketContinuidadDemo(id);
  } catch {
    // La clave de demo sólo se devuelve una vez; no perderla por un fallo
    // secundario al emitir el enlace de continuidad.
  }
  return fila;
}

export function demoAccesoUrl(): string | null {
  if (typeof window === "undefined") return null;
  // La clave nunca va en URL. El token de continuidad usa un fragmento y se
  // elimina del historial al capturarse en el navegador.
  return `${window.location.origin}/acceso`;
}

export function demoContinuidadUrl(demo: Pick<DemoConfirmada, "continuidadToken">): string | null {
  return demo.continuidadToken ? urlAccesoConContinuidad(demo.continuidadToken) : null;
}

export function demoCartaUrl(
  demo: Pick<DemoSolicitud, "slug"> | Pick<DemoConfirmada, "slug">,
): string | null {
  if (!demo.slug || typeof window === "undefined") return null;
  return `${window.location.origin}/c/${demo.slug}`;
}

function telefonoWhatsApp(telefono: string): string {
  return telefono.replace(/\D/g, "");
}

/** Texto revisable que el equipo abre en WhatsApp; nunca envía mensajes automáticamente. */
export function whatsappSolicitudUrl(
  demo: Pick<DemoSolicitud, "telefono" | "nombre" | "negocio">,
): string | null {
  const telefono = telefonoWhatsApp(demo.telefono ?? "");
  if (telefono.length < 8) return null;
  const mensaje = `Hola ${demo.nombre}, recibimos tu solicitud de demo para ${demo.negocio}. El equipo de BJresto está revisándola y te confirmará por este medio la entrega de tus accesos para probar 7 días sin compromiso.`;
  return `https://wa.me/${telefono}?text=${encodeURIComponent(mensaje)}`;
}

/** Mensaje de entrega de accesos después de confirmar la demo. */
export function whatsappConfirmacionUrl(demo: DemoConfirmada): string | null {
  const telefono = telefonoWhatsApp(demo.telefono);
  const acceso = demoAccesoUrl();
  const continuidad = demoContinuidadUrl(demo);
  if (telefono.length < 8 || !acceso) return null;
  const desde = new Date(`${demo.demo_desde}T12:00:00`).toLocaleDateString("es-CL");
  const hasta = new Date(`${demo.demo_hasta}T12:00:00`).toLocaleDateString("es-CL");
  const mensaje = [
    `Hola ${demo.nombre}, ¡tu demo de BJresto para ${demo.negocio} está confirmada!`,
    `Tienes 7 días sin compromiso, desde el ${desde} hasta el ${hasta}.`,
    "Accede con este enlace (se limpia automáticamente al abrirlo):",
    acceso,
    "Por seguridad, el correo y la clave se entregan por un canal separado; no se incluyen en este enlace.",
    ...(continuidad
      ? [
          "Guarda este enlace: al terminar la prueba podrás responder una breve encuesta, revisar los planes y enviar el comprobante de transferencia para solicitar continuidad.",
          continuidad,
        ]
      : []),
    "Si necesitas accesos para garzones, cocina, caja o encargados, responde a este WhatsApp y te ayudamos.",
  ].join("\n\n");
  return `https://wa.me/${telefono}?text=${encodeURIComponent(mensaje)}`;
}

export function textoCredencialesDemo(demo: DemoConfirmada): string {
  const acceso = demoAccesoUrl() ?? "";
  const continuidad = demoContinuidadUrl(demo);
  return [
    `Demo BJresto confirmada · ${demo.negocio}`,
    `Correo: ${demo.correo}`,
    `Clave: ${demo.clave}`,
    `Acceso: ${acceso}`,
    `Prueba: ${demo.demo_desde} al ${demo.demo_hasta}`,
    ...(continuidad ? [`Encuesta y continuidad al finalizar los 7 días: ${continuidad}`] : []),
  ].join("\n");
}
