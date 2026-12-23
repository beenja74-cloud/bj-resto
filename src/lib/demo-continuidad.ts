import { supabase } from "@/integrations/supabase/client";

const TICKET_KEY = "bjresto_demo_continuidad_ticket_v1";
const TICKET_PATTERN = /^[a-f0-9]{64}$/i;

export interface TransferenciaContinuidad {
  titular: string | null;
  rut_titular: string | null;
  banco: string | null;
  tipo_cuenta: string | null;
  numero_cuenta: string | null;
  correo: string | null;
  instrucciones: string | null;
}

export interface ContinuidadDemoEstado {
  negocio: string;
  demo_hasta: string;
  expirado: boolean;
  enviado: boolean;
  transferencia: TransferenciaContinuidad | null;
}

export interface ContinuidadDemoEncuesta {
  mejoras: string;
  precioMensual: number;
  recomendacion: number;
  facilidad: number;
  plan: "basico" | "full" | "no_se";
  nombreComprobante: string;
  mimeComprobante: string;
  comprobanteBase64: string;
  aceptaPrivacidad: boolean;
}

export interface ContinuidadDemoRevision {
  demo_id: string;
  negocio: string;
  plan: string | null;
  mejoras: string | null;
  precio_mensual_clp: number | null;
  recomendacion: number | null;
  facilidad: number | null;
  comprobante_nombre: string | null;
  enviado_at: string | null;
  revision_estado: "pendiente" | "aprobada" | "rechazada";
}

export interface ComprobanteContinuidad {
  nombre: string;
  mime: string;
  contenido_base64: string;
}

function ticketRows(data: unknown): ContinuidadDemoEstado | null {
  if (!Array.isArray(data) || !data.length) return null;
  return data[0] as ContinuidadDemoEstado;
}

export async function crearTicketContinuidadDemo(demoId: string): Promise<string> {
  const { data, error } = await supabase.rpc("saas_demo_continuidad_ticket_crear", {
    p_demo_id: demoId,
  });
  if (error) throw new Error(error.message);
  const token = typeof data === "string" ? data : null;
  if (!token || !TICKET_PATTERN.test(token)) {
    throw new Error("No recibimos un enlace de continuidad válido.");
  }
  return token;
}

export function urlAccesoConContinuidad(token: string): string | null {
  if (typeof window === "undefined" || !TICKET_PATTERN.test(token)) return null;
  return `${window.location.origin}/acceso#continuidad=${token}`;
}

/** Captura el ticket del fragmento antes de que la aplicación limpie la URL. */
export function capturarTicketContinuidad(): string | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash.startsWith("#")
    ? window.location.hash.slice(1)
    : window.location.hash;
  const token = new URLSearchParams(hash).get("continuidad");
  if (!token || !TICKET_PATTERN.test(token)) return null;
  try {
    window.localStorage.setItem(TICKET_KEY, token.toLowerCase());
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + window.location.search,
    );
    return token.toLowerCase();
  } catch {
    return null;
  }
}

export function leerTicketContinuidad(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const token = window.localStorage.getItem(TICKET_KEY);
    return token && TICKET_PATTERN.test(token) ? token : null;
  } catch {
    return null;
  }
}

export async function cargarEstadoContinuidad(token: string): Promise<ContinuidadDemoEstado> {
  const { data, error } = await supabase.rpc("saas_demo_continuidad_estado", {
    p_token: token,
  });
  if (error) throw new Error(error.message);
  const row = ticketRows(data);
  if (!row) throw new Error("El enlace de continuidad no es válido o ya venció.");
  return row;
}

export async function enviarEncuestaContinuidad(
  token: string,
  input: ContinuidadDemoEncuesta,
): Promise<void> {
  const { error } = await supabase.rpc("saas_demo_continuidad_enviar", {
    p_token: token,
    p_mejoras: input.mejoras.trim(),
    p_precio_mensual: input.precioMensual,
    p_recomendacion: input.recomendacion,
    p_facilidad: input.facilidad,
    p_plan: input.plan,
    p_comprobante_nombre: input.nombreComprobante,
    p_comprobante_mime: input.mimeComprobante,
    p_comprobante_base64: input.comprobanteBase64,
    p_acepta_privacidad: input.aceptaPrivacidad,
  });
  if (error) throw new Error(error.message);
}

export async function fetchContinuidadRevisiones(): Promise<ContinuidadDemoRevision[]> {
  const { data, error } = await supabase.rpc("saas_demo_continuidad_listar");
  if (error) throw new Error(error.message);
  return (data as ContinuidadDemoRevision[] | null) ?? [];
}

export async function fetchComprobanteContinuidad(demoId: string): Promise<ComprobanteContinuidad> {
  const { data, error } = await supabase.rpc("saas_demo_continuidad_comprobante", {
    p_demo_id: demoId,
  });
  if (error) throw new Error(error.message);
  const row = (data as ComprobanteContinuidad[] | null)?.[0];
  if (!row?.contenido_base64) throw new Error("No encontramos el comprobante.");
  return row;
}

export async function revisarContinuidad(demoId: string, aprobar: boolean): Promise<void> {
  const { error } = await supabase.rpc("saas_demo_continuidad_revisar", {
    p_demo_id: demoId,
    p_aprobar: aprobar,
  });
  if (error) throw new Error(error.message);
}

export async function archivoABase64(file: File): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer el comprobante."));
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const separator = result.indexOf(",");
      if (separator < 0) reject(new Error("El archivo no se pudo procesar."));
      else resolve(result.slice(separator + 1));
    };
    reader.readAsDataURL(file);
  });
}
