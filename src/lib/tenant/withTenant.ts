/* ============================================================================
 * Un solo guardián para las rutas de servidor.
 *
 * Antes cada endpoint decidía por su cuenta si la llamada era legítima (a veces
 * sólo miraba el `Origin`, que no es autenticación). Ahora todos envuelven su
 * handler con `withTenant()` y heredan gratis:
 *
 *   1. Token del turno obligatorio (`x-pos-token`), validado contra la base.
 *   2. Permiso comprobado con `pos_authorize` (la misma regla que usa la app).
 *   3. Local resuelto en el servidor: el endpoint recibe `sucursalId` y no
 *      puede cobrarle a otro restaurante aunque el navegador mienta.
 *   4. Límite de llamadas por local, para que un ataque a un local no deje sin
 *      servicio a los demás.
 *
 * Este archivo es sólo de servidor: importa `client.server` dentro del handler.
 * ========================================================================== */

export interface ApiTenantContext {
  /** Tenant dueño de la sucursal operativa, resuelto por el servidor. */
  tenantId: string;
  /** Local dueño de la operación, resuelto en la base. */
  sucursalId: string;
  sucursalSlug: string;
  staffId: string | null;
  staffName: string | null;
  role: string | null;
  /** Cliente con service role (ya pasó la autenticación de arriba). */
  db: Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];
}

export interface WithTenantOptions {
  /** Permiso que exige la base (`cobrar`, `caja_abrir`, `menu`, …). */
  accion?: string;
  /** Llamadas permitidas por local dentro de la ventana. */
  limite?: number;
  /** Ventana del límite, en segundos. */
  ventanaSegundos?: number;
}

type Handler = (ctx: ApiTenantContext, request: Request) => Promise<Response>;

/** Memoria de límites por local (por instancia de servidor). */
const golpes = new Map<string, number[]>();

function dentroDelLimite(clave: string, limite: number, ventanaMs: number): boolean {
  const ahora = Date.now();
  const previos = (golpes.get(clave) ?? []).filter((t) => ahora - t < ventanaMs);
  previos.push(ahora);
  golpes.set(clave, previos);
  if (golpes.size > 500) {
    for (const [k, v] of golpes) if (v.every((t) => ahora - t > ventanaMs)) golpes.delete(k);
  }
  return previos.length <= limite;
}

export function withTenant(handler: Handler, opciones: WithTenantOptions = {}) {
  const accion = opciones.accion ?? "cobrar";
  const limite = opciones.limite ?? 60;
  const ventanaMs = (opciones.ventanaSegundos ?? 60) * 1000;

  return async ({ request }: { request: Request }): Promise<Response> => {
    const token = request.headers.get("x-pos-token");
    if (!token) return Response.json({ error: "Sin turno abierto" }, { status: 401 });

    const slug = request.headers.get("x-pos-sucursal");
    if (!slug) return Response.json({ error: "Sucursal requerida" }, { status: 400 });

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const contexto = await supabaseAdmin.rpc("pos_api_contexto", {
      p_token: token,
      p_sucursal: slug,
      p_action: accion,
    });

    // No existe un fallback seguro: `pos_authorize` no recibe la sucursal y
    // resolverla después desde `x-pos-sucursal` permitiría cruzar locales si
    // la RPC canónica falta o falla. En ese caso se debe detener el endpoint.
    if (contexto.error)
      return Response.json({ error: "Autorización temporalmente no disponible" }, { status: 503 });

    const d = (Array.isArray(contexto.data) ? contexto.data[0] : contexto.data) as {
      staff_id?: string;
      name?: string;
      role?: string;
      sucursal_id?: string;
      sucursal_slug?: string;
    } | null;
    if (!d || !d.sucursal_id)
      return Response.json({ error: "Turno inválido o sin permiso" }, { status: 401 });

    const sucursalId = d.sucursal_id;
    const sucursalSlug = d.sucursal_slug ?? slug;
    if (sucursalSlug !== slug)
      return Response.json({ error: "Sucursal no autorizada" }, { status: 403 });

    const sucursal = await supabaseAdmin
      .from("saas_sucursales")
      .select("restaurante_id")
      .eq("id", sucursalId)
      .maybeSingle();
    if (sucursal.error || !sucursal.data?.restaurante_id)
      return Response.json({ error: "No se pudo resolver el tenant operativo" }, { status: 503 });

    const ctx: ApiTenantContext = {
      tenantId: sucursal.data.restaurante_id,
      sucursalId,
      sucursalSlug,
      staffId: d.staff_id ?? null,
      staffName: d.name ?? null,
      role: d.role ?? null,
      db: supabaseAdmin,
    };

    /* La llamada canónica ya validó actor, tenant, sucursal y permiso. */

    const clave = `${ctx.sucursalId}::${accion}`;
    if (!dentroDelLimite(clave, limite, ventanaMs))
      return Response.json(
        { error: "Demasiadas peticiones desde este local, intenta en un momento" },
        { status: 429 },
      );

    return handler(ctx, request);
  };
}
