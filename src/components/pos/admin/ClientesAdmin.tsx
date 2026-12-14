import { useCallback, useMemo, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Gift, RefreshCw, Search, ShieldCheck, Star, Percent, Plus } from "lucide-react";

import { BusyButton } from "@/components/pos/Loaders";
import { BlobAvatar } from "@/components/pos/BlobAvatar";
import { PosEmptyState, PosInput, PosKpi } from "@/components/pos/PosPrimitives";
import { useAuth } from "@/lib/auth-context";
import { formatCLP } from "@/lib/pos-data";
import {
  canjearPremioCliente,
  clientesStats,
  fidelidadConfig,
  guardarAvatarCliente,
  guardarBeneficioCliente,
  guardarDescuentoCliente,
  guardarFidelidadConfig,
  listarBeneficiosCliente,
  listarClientes,
  productosCliente,
  solicitarDerechoCliente,
  visitasCliente,
  type Cliente,
} from "@/lib/fidelidad";

/* ================================================================
 * Clientes y tarjeta de fidelización · panel de admin
 * Se ve quién está registrado, cuántos sellos lleva, qué consumió y
 * se entrega el premio cuando completa la tarjeta.
 * ============================================================== */

const inputCls =
  "rounded-lg border-2 border-ink bg-canvas px-2.5 py-2 text-sm outline-none focus:ring-2 focus:ring-ink/20";

function fecha(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString("es-CL", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
}

export function ClientesAdmin() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const [busqueda, setBusqueda] = useState("");
  const [abierto, setAbierto] = useState<string | null>(null);

  const clientesQuery = useQuery({
    queryKey: ["admin", "clientes"],
    staleTime: 30_000,
    placeholderData: keepPreviousData,
    queryFn: async () => listarClientes("", 300),
  });
  const statsQuery = useQuery({
    queryKey: ["admin", "clientes", "stats"],
    staleTime: 30_000,
    queryFn: async () => clientesStats(),
  });
  const configQuery = useQuery({
    queryKey: ["admin", "fidelidad", "config"],
    staleTime: 60_000,
    queryFn: async () => fidelidadConfig(),
  });

  // Lista estable: si se recreara en cada render, el buscador recalcularía
  // siempre y la tabla parpadearía.
  const clientes = useMemo(
    () => clientesQuery.data?.clientes ?? [],
    [clientesQuery.data?.clientes],
  );

  const error = clientesQuery.data?.error ?? null;
  const config = configQuery.data ?? null;
  const meta = Math.max(1, config?.meta ?? 10);

  const recargar = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "clientes"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "fidelidad", "config"] }),
    ]);
  }, [queryClient]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return clientes;
    const soloNumeros = q.replace(/[^0-9]/g, "");
    return clientes.filter(
      (c) =>
        c.nombre.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (soloNumeros !== "" && c.telefono.includes(soloNumeros)),
    );
  }, [clientes, busqueda]);

  return (
    <div className="space-y-4">
      <ConfigCard onSaved={recargar} />
      <BeneficiosCard />

      <div className="rounded-xl border-2 border-ink bg-sky/20 px-3 py-3 text-xs">
        <p className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="size-4" aria-hidden /> Gestión responsable de clientes
        </p>
        <p className="mt-1 text-ink/70">
          Usa esta sección sólo para atender el servicio del local. Fidelización y concursos son
          finalidades separadas: el concurso es opcional y el cliente puede pedir acceso,
          rectificación, supresión, oposición o portabilidad. Las solicitudes quedan registradas
          para seguimiento.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-1 items-center gap-2">
          <Search className="size-4 text-ink/40" aria-hidden />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, teléfono o correo"
            aria-label="Buscar cliente"
            className={`${inputCls} min-w-40 flex-1`}
          />
        </div>
        <BusyButton
          busyLabel="Actualizando…"
          onClick={() => void recargar()}
          className="inline-flex items-center gap-1.5 rounded-lg border-2 border-ink bg-canvas px-3 py-2 text-xs font-semibold"
        >
          <RefreshCw className="size-3.5" aria-hidden /> Actualizar
        </BusyButton>
      </div>

      {statsQuery.data && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <PosKpi label="Clientes" value={String(statsQuery.data.clientes)} />
          <PosKpi label="Visitas" value={String(statsQuery.data.visitas)} />
          <PosKpi label="Premios entregados" value={String(statsQuery.data.premios)} />
          <PosKpi label="Tarjetas completas" value={String(statsQuery.data.listos)} />
        </div>
      )}

      {error && (
        <p className="rounded-xl border-2 border-dashed border-ink px-3 py-2 text-sm">{error}</p>
      )}

      {clientesQuery.isPending ? (
        <p className="text-sm text-ink/50">Cargando clientes…</p>
      ) : filtrados.length === 0 ? (
        <PosEmptyState>
          Todavía no hay clientes registrados. Se registran en caja al cobrar.
        </PosEmptyState>
      ) : (
        <ul className="space-y-2">
          {filtrados.map((c) => (
            <ClienteRow
              key={c.id}
              cliente={c}
              meta={meta}
              premio={config?.premio ?? ""}
              abierto={abierto === c.id}
              onToggle={() => setAbierto(abierto === c.id ? null : c.id)}
              onCanjeado={recargar}
              actor={session?.name ?? ""}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function BeneficiosCard() {
  const queryClient = useQueryClient();
  const { data = [] } = useQuery({
    queryKey: ["admin", "clientes", "beneficios"],
    queryFn: listarBeneficiosCliente,
    staleTime: 30_000,
  });
  const [meta, setMeta] = useState(3);
  const [minimo, setMinimo] = useState(20_000);
  const [recompensa, setRecompensa] = useState("Bebida de litro");
  const [nombre, setNombre] = useState("Beneficio frecuente");
  const [guardando, setGuardando] = useState(false);

  async function guardar() {
    setGuardando(true);
    const result = await guardarBeneficioCliente({
      nombre,
      comidasMeta: meta,
      minimoPorVisita: minimo,
      recompensa,
      activo: true,
    });
    setGuardando(false);
    if (result.error) toast.error(result.error);
    else {
      toast.success("Beneficio guardado para esta sucursal");
      await queryClient.invalidateQueries({ queryKey: ["admin", "clientes", "beneficios"] });
    }
  }

  return (
    <div className="space-y-2 rounded-xl border-2 border-ink bg-lime/20 px-3 py-3">
      <div className="flex items-center gap-2">
        <Gift className="size-4" aria-hidden />
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/60">
          Beneficios por frecuencia
        </p>
      </div>
      <p className="text-xs text-ink/70">
        Cada sucursal configura sus propias reglas. Sólo cuentan visitas sobre el mínimo indicado.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs">
          Nombre
          <PosInput
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className="mt-1 w-44"
          />
        </label>
        <label className="text-xs">
          Comidas
          <PosInput
            type="number"
            min={1}
            max={100}
            value={meta}
            onChange={(e) => setMeta(Math.max(1, Number(e.target.value) || 1))}
            className="mt-1 w-24"
          />
        </label>
        <label className="text-xs">
          Mínimo
          <PosInput
            type="number"
            min={0}
            value={minimo}
            onChange={(e) => setMinimo(Math.max(0, Number(e.target.value) || 0))}
            className="mt-1 w-28"
          />
        </label>
        <label className="text-xs">
          Recompensa
          <PosInput
            value={recompensa}
            onChange={(e) => setRecompensa(e.target.value)}
            className="mt-1 w-48"
          />
        </label>
        <BusyButton
          busyLabel="Guardando…"
          disabled={guardando}
          onClick={() => void guardar()}
          className="inline-flex items-center gap-1 rounded-lg border-2 border-ink bg-ink px-3 py-2 text-xs font-semibold text-canvas"
        >
          <Plus className="size-3.5" />
          Agregar
        </BusyButton>
      </div>
      {data.length > 0 && (
        <div className="flex flex-wrap gap-1 text-[11px]">
          {data.map((b) => (
            <span key={b.id} className="rounded-md border border-ink/30 bg-canvas px-2 py-1">
              {b.comidasMeta} comidas · {formatCLP(b.minimoPorVisita)} · {b.recompensa}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function ConfigCard({ onSaved }: { onSaved: () => Promise<void> }) {
  const { data } = useQuery({
    queryKey: ["admin", "fidelidad", "config"],
    staleTime: 60_000,
    queryFn: async () => fidelidadConfig(),
  });
  const [meta, setMeta] = useState<number | null>(null);
  const [premio, setPremio] = useState<string | null>(null);
  const [activo, setActivo] = useState<boolean | null>(null);
  const [guardando, setGuardando] = useState(false);

  const metaVal = meta ?? data?.meta ?? 10;
  const premioVal = premio ?? data?.premio ?? "";
  const activoVal = activo ?? data?.activo ?? true;

  async function guardar() {
    setGuardando(true);
    try {
      const { error } = await guardarFidelidadConfig({
        activo: activoVal,
        meta: metaVal,
        premio: premioVal,
      });
      if (error) {
        toast.error(error);
        return;
      }
      toast.success("Tarjeta de fidelización guardada 🧡");
      await onSaved();
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="space-y-2 rounded-xl border-2 border-ink bg-canvas px-3 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
        Tarjeta de fidelización
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={activoVal}
            onChange={(e) => setActivo(e.target.checked)}
            className="size-4 accent-current"
          />
          Activa
        </label>
        <label className="flex items-center gap-2 text-sm">
          Sellos para el premio
          <input
            type="number"
            min={1}
            max={50}
            value={metaVal}
            onChange={(e) => setMeta(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
            className={`${inputCls} w-20`}
          />
        </label>
        <label className="flex flex-1 items-center gap-2 text-sm">
          Premio
          <input
            value={premioVal}
            onChange={(e) => setPremio(e.target.value.slice(0, 120))}
            placeholder="Un café, un postre, la oferta del día…"
            className={`${inputCls} min-w-40 flex-1`}
          />
        </label>
        <BusyButton
          busyLabel="Guardando…"
          disabled={guardando}
          onClick={() => void guardar()}
          className="rounded-lg border-2 border-ink bg-ink px-3 py-2 text-xs font-semibold text-canvas disabled:opacity-40"
        >
          Guardar
        </BusyButton>
      </div>
    </div>
  );
}

function ClienteRow({
  cliente,
  meta,
  premio,
  abierto,
  onToggle,
  onCanjeado,
  actor,
}: {
  cliente: Cliente;
  meta: number;
  premio: string;
  abierto: boolean;
  onToggle: () => void;
  onCanjeado: () => Promise<void>;
  actor: string;
}) {
  const completo = cliente.sellos >= meta;
  const detalle = useQuery({
    queryKey: ["admin", "clientes", cliente.id, "detalle"],
    enabled: abierto,
    staleTime: 30_000,
    queryFn: async () => ({
      visitas: await visitasCliente(cliente.id),
      productos: await productosCliente(cliente.id),
    }),
  });

  async function canjear() {
    const res = await canjearPremioCliente(cliente.id, actor);
    if ("error" in res) {
      toast.error(res.error);
      return;
    }
    toast.success(`Premio entregado · quedan ${res.sellos} sellos`);
    await onCanjeado();
  }

  async function descuento() {
    const tipo = window.prompt("Tipo de descuento: monto o porcentaje", "porcentaje")?.trim();
    if (tipo !== "monto" && tipo !== "porcentaje") return;
    const valor = Number(
      window.prompt(tipo === "porcentaje" ? "Porcentaje (máximo 100)" : "Monto en pesos", "10"),
    );
    if (!Number.isFinite(valor) || valor <= 0 || (tipo === "porcentaje" && valor > 100)) return;
    const motivo =
      window.prompt("Motivo (familiar, influencer, cortesía…)", "Beneficio autorizado") ?? "";
    const res = await guardarDescuentoCliente({
      clienteId: cliente.id,
      tipo,
      valor: Math.round(valor),
      motivo,
      maxUsos: 1,
    });
    if (res.error) toast.error(res.error);
    else toast.success("Descuento creado y aislado a esta sucursal");
  }

  async function cambiarAvatar() {
    const seed =
      window.prompt("Semilla del avatar Blob (no uses datos sensibles)", cliente.avatarSeed) ??
      cliente.avatarSeed;
    const res = await guardarAvatarCliente(cliente.id, seed);
    if (res.error) toast.error(res.error);
    else toast.success("Avatar Blob actualizado");
  }

  return (
    <li className="rounded-xl border-2 border-ink bg-canvas">
      <button
        onClick={onToggle}
        className="flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left"
      >
        <BlobAvatar
          seed={cliente.avatarSeed}
          label={cliente.nombre || cliente.telefono}
          size="sm"
        />
        <span className="font-display text-sm font-semibold">{cliente.nombre || "Sin nombre"}</span>
        <span className="text-[11px] text-ink/60">{cliente.telefono}</span>
        {cliente.email && <span className="text-[11px] text-ink/45">{cliente.email}</span>}
        {cliente.consentimientoFidelidad && (
          <span className="rounded-md border border-ink/30 bg-lime/30 px-1.5 py-0.5 text-[10px] font-semibold">
            Fidelidad
          </span>
        )}
        {cliente.consentimientoConcurso && (
          <span className="rounded-md border border-ink/30 bg-butter px-1.5 py-0.5 text-[10px] font-semibold">
            Concurso
          </span>
        )}
        <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold">
          <Star className="size-3.5" aria-hidden />
          {cliente.sellos} / {meta}
        </span>
        <span className="text-[11px] text-ink/60">
          {cliente.visitas} visitas · {formatCLP(cliente.totalGastado)}
        </span>
        {completo && (
          <span className="inline-flex items-center gap-1 rounded-lg border-2 border-ink bg-butter px-2 py-0.5 text-[11px] font-semibold">
            <Gift className="size-3.5" aria-hidden /> Premio listo
          </span>
        )}
      </button>

      {abierto && (
        <div className="space-y-3 border-t-2 border-dashed border-ink px-3 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink/60">
            <span>Última visita: {fecha(cliente.ultimaVisita)}</span>
            <span>Premios entregados: {cliente.premios}</span>
            {completo && (
              <BusyButton
                busyLabel="Entregando…"
                onClick={() => void canjear()}
                className="ml-auto rounded-lg border-2 border-ink bg-ink px-3 py-1.5 text-xs font-semibold text-canvas"
              >
                Entregar {premio || "premio"}
              </BusyButton>
            )}
            <button
              className="inline-flex items-center gap-1 rounded-lg border-2 border-ink bg-butter px-2 py-1.5 text-xs font-semibold"
              onClick={() => void descuento()}
            >
              <Percent className="size-3.5" /> Descuento
            </button>
            <button
              className="rounded-lg border-2 border-ink bg-card px-2 py-1.5 text-xs font-semibold"
              onClick={() => void cambiarAvatar()}
            >
              Cambiar Blob
            </button>
            <button
              className="rounded-lg border-2 border-ink bg-card px-2 py-1.5 font-semibold"
              onClick={() => {
                const tipo = window
                  .prompt(
                    "Derecho solicitado: acceso, rectificacion, supresion, oposicion o portabilidad",
                    "acceso",
                  )
                  ?.trim()
                  .toLowerCase();
                if (
                  !tipo ||
                  !["acceso", "rectificacion", "supresion", "oposicion", "portabilidad"].includes(
                    tipo,
                  )
                )
                  return;
                void solicitarDerechoCliente(
                  cliente.id,
                  tipo as "acceso" | "rectificacion" | "supresion" | "oposicion" | "portabilidad",
                ).then((res) => {
                  if (res.error) toast.error(res.error);
                  else toast.success("Solicitud de privacidad registrada");
                });
              }}
            >
              Registrar solicitud de privacidad
            </button>
          </div>

          {detalle.isPending ? (
            <p className="text-ink/50">Cargando consumo…</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                  Lo que más consume
                </p>
                {(detalle.data?.productos.length ?? 0) === 0 ? (
                  <p className="text-[12px] text-ink/50">Sin consumo registrado todavía.</p>
                ) : (
                  <ul className="mt-1 space-y-0.5 text-[12px]">
                    {detalle.data?.productos.map((p) => (
                      <li key={p.nombre} className="flex justify-between gap-2">
                        <span>
                          {p.cantidad}× {p.nombre}
                        </span>
                        <span className="font-semibold">{formatCLP(Math.round(p.gastado))}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                  Últimas visitas
                </p>
                {(detalle.data?.visitas.length ?? 0) === 0 ? (
                  <p className="text-[12px] text-ink/50">Aún no tiene visitas.</p>
                ) : (
                  <ul className="mt-1 space-y-0.5 text-[12px]">
                    {detalle.data?.visitas.map((v) => (
                      <li key={v.id} className="flex justify-between gap-2">
                        <span>
                          {fecha(v.creadoEn)}
                          {v.mesa && v.mesa !== "premio" ? ` · mesa ${v.mesa}` : ""}
                          {v.sellos < 0 ? " · premio entregado" : ""}
                        </span>
                        <span className="font-semibold">{formatCLP(v.total)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

export default ClientesAdmin;
