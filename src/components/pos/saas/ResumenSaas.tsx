import type { ReactNode } from "react";
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CircleDollarSign,
  PowerOff,
  Zap,
} from "lucide-react";
import type { SaasSucursal } from "@/lib/saas";

/** Números globales del servicio, calculados desde el panel. */
export interface ResumenCifras {
  restaurantes: number;
  sucursales: number;
  operando: number;
  sinDia: number;
  suspendidas: number;
  porVencer: number;
  ingresoDia: number;
  cobrado: number;
}

export function calcularResumen(filas: SaasSucursal[]): ResumenCifras {
  const operando = filas.filter((f) => f.activa && f.dia_pagado);
  return {
    restaurantes: new Set(filas.map((f) => f.restaurante_id)).size,
    sucursales: filas.length,
    operando: operando.length,
    sinDia: filas.filter((f) => f.activa && !f.dia_pagado).length,
    suspendidas: filas.filter((f) => !f.activa).length,
    porVencer: filas.filter((f) => f.activa && f.dias_restantes > 0 && f.dias_restantes <= 2)
      .length,
    ingresoDia: operando.reduce((t, f) => t + f.precio_dia, 0),
    cobrado: filas.reduce((t, f) => t + f.total_cobrado, 0),
  };
}

const pesos = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;

function Kpi({
  icono,
  titulo,
  valor,
  pie,
  tono = "bg-card",
}: {
  icono: ReactNode;
  titulo: string;
  valor: string;
  pie?: string;
  tono?: string;
}) {
  return (
    <div className={`flex flex-col gap-0.5 rounded-xl border border-ink/15 px-2.5 py-1.5 ${tono}`}>
      <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-ink/55">
        {icono}
        {titulo}
      </p>
      <p className="font-display text-lg font-bold leading-none">{valor}</p>
      {pie && <p className="text-[10px] leading-tight text-ink/50">{pie}</p>}
    </div>
  );
}

/** Tira compacta de indicadores del negocio completo (todos los restaurantes). */
export function ResumenSaas({ cifras }: { cifras: ResumenCifras }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
      <Kpi
        icono={<Zap className="size-3" aria-hidden />}
        titulo="Operando"
        valor={`${cifras.operando}/${cifras.sucursales}`}
        pie={`${cifras.restaurantes} restaurante(s)`}
        tono="bg-lime/30"
      />
      <Kpi
        icono={<CircleDollarSign className="size-3" aria-hidden />}
        titulo="Ingreso hoy"
        valor={pesos(cifras.ingresoDia)}
        pie={`Histórico ${pesos(cifras.cobrado)}`}
        tono="bg-butter/40"
      />
      <Kpi
        icono={<CalendarClock className="size-3" aria-hidden />}
        titulo="Por vencer"
        valor={String(cifras.porVencer)}
        pie="≤ 2 días"
      />
      <Kpi
        icono={<AlertTriangle className="size-3" aria-hidden />}
        titulo="Sin activar"
        valor={String(cifras.sinDia)}
        pie="Hoy sin pagar"
      />
      <Kpi
        icono={<PowerOff className="size-3" aria-hidden />}
        titulo="Suspendidos"
        valor={String(cifras.suspendidas)}
        pie="Apagados"
      />
      <Kpi
        icono={<Building2 className="size-3" aria-hidden />}
        titulo="Promedio/local"
        valor={pesos(cifras.sucursales ? cifras.cobrado / cifras.sucursales : 0)}
        pie="Cobrado histórico"
      />
    </div>
  );
}
