import { supabase } from "@/integrations/supabase/client";

export type EstadoPago = "al_dia" | "vence_pronto" | "vencida" | "sin_pago" | "archivada";

export interface IngresosResumen {
  desde: string;
  hasta: string;
  ingresoCobrado: number;
  diasPagados: number;
  sucursalesPagadoras: number;
  ticketPromedio: number;
  regalos: number;
  pruebas: number;
  sucursalesActivas: number;
  sucursalesVencidas: number;
}

export interface PagoCalendario {
  sucursalId: string;
  restauranteId: string;
  restaurante: string;
  sucursal: string;
  activa: boolean;
  archivada: boolean;
  precioDia: number;
  ultimoDia: string | null;
  diasRestantes: number;
  ultimoPago: string | null;
  ultimoPagoMonto: number;
  cobradoPeriodo: number;
  diasPagadosPeriodo: number;
  regalosPeriodo: number;
  pruebasPeriodo: number;
  cobradoHistorico: number;
  estado: EstadoPago;
}

export interface PagoHistorial {
  id: string;
  fecha: string;
  origen: "pago" | "regalo" | "prueba";
  monto: number;
  nota: string | null;
  creado: string;
}

const texto = (v: unknown) => (typeof v === "string" ? v : "");
const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);

function errorDe(error: { message: string } | null): Error | null {
  return error ? new Error(error.message) : null;
}

export function rangoPorDefecto(): { desde: string; hasta: string } {
  const hasta = new Date();
  const desde = new Date(hasta);
  desde.setDate(desde.getDate() - 29);
  return { desde: desde.toISOString().slice(0, 10), hasta: hasta.toISOString().slice(0, 10) };
}

export function etiquetaEstado(estado: EstadoPago): string {
  return {
    al_dia: "Al día",
    vence_pronto: "Vence pronto",
    vencida: "Vencida",
    sin_pago: "Sin pago",
    archivada: "Archivada",
  }[estado];
}

export function tonoEstado(estado: EstadoPago): string {
  return {
    al_dia: "bg-lime/40",
    vence_pronto: "bg-butter/70",
    vencida: "bg-coral/60",
    sin_pago: "bg-coral/30",
    archivada: "bg-ink/10",
  }[estado];
}

export async function fetchIngresosResumen(
  desde: string,
  hasta: string,
): Promise<IngresosResumen | null> {
  const { data, error } = await supabase.rpc("saas_ingresos_resumen", {
    p_desde: desde,
    p_hasta: hasta,
  });
  const e = errorDe(error);
  if (e) throw e;
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  if (!row) return null;
  return {
    desde: texto(row["desde"]),
    hasta: texto(row["hasta"]),
    ingresoCobrado: numero(row["ingreso_cobrado"]),
    diasPagados: numero(row["dias_pagados"]),
    sucursalesPagadoras: numero(row["sucursales_pagadoras"]),
    ticketPromedio: numero(row["ticket_promedio"]),
    regalos: numero(row["regalos"]),
    pruebas: numero(row["pruebas"]),
    sucursalesActivas: numero(row["sucursales_activas"]),
    sucursalesVencidas: numero(row["sucursales_vencidas"]),
  };
}

export async function fetchPagosCalendario(opts: {
  desde: string;
  hasta: string;
  busqueda?: string;
  estado?: EstadoPago | "";
}): Promise<PagoCalendario[]> {
  const { data, error } = await supabase.rpc("saas_pagos_calendario", {
    p_desde: opts.desde,
    p_hasta: opts.hasta,
    p_busqueda: opts.busqueda?.trim() || null,
    p_estado: opts.estado || null,
    p_limite: 500,
  });
  const e = errorDe(error);
  if (e) throw e;
  return ((data as Record<string, unknown>[] | null) ?? []).map((r) => ({
    sucursalId: texto(r["sucursal_id"]),
    restauranteId: texto(r["restaurante_id"]),
    restaurante: texto(r["restaurante"]),
    sucursal: texto(r["sucursal"]),
    activa: r["activa"] === true,
    archivada: r["archivada"] === true,
    precioDia: numero(r["precio_dia"]),
    ultimoDia: texto(r["ultimo_dia"]) || null,
    diasRestantes: numero(r["dias_restantes"]),
    ultimoPago: texto(r["ultimo_pago"]) || null,
    ultimoPagoMonto: numero(r["ultimo_pago_monto"]),
    cobradoPeriodo: numero(r["cobrado_periodo"]),
    diasPagadosPeriodo: numero(r["dias_pagados_periodo"]),
    regalosPeriodo: numero(r["regalos_periodo"]),
    pruebasPeriodo: numero(r["pruebas_periodo"]),
    cobradoHistorico: numero(r["cobrado_historico"]),
    estado: (texto(r["estado"]) || "sin_pago") as EstadoPago,
  }));
}

export async function fetchPagoHistorial(
  sucursalId: string,
  desde?: string,
  hasta?: string,
): Promise<PagoHistorial[]> {
  const { data, error } = await supabase.rpc("saas_pagos_historial", {
    p_sucursal: sucursalId,
    p_desde: desde ?? null,
    p_hasta: hasta ?? null,
    p_limite: 200,
  });
  const e = errorDe(error);
  if (e) throw e;
  return ((data as Record<string, unknown>[] | null) ?? []).map((r) => ({
    id: texto(r["id"]),
    fecha: texto(r["fecha"]),
    origen: (texto(r["origen"]) || "pago") as PagoHistorial["origen"],
    monto: numero(r["monto"]),
    nota: texto(r["nota"]) || null,
    creado: texto(r["creado"]),
  }));
}
