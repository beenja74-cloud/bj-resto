import { supabase } from "@/integrations/supabase/client";
import { readPosCache, writePosCache } from "@/lib/pos-cache";
import { flushQueue, isNetworkFailure, isOffline, reportNetwork } from "@/lib/offline-queue";
import { setOfflineSyncHandler } from "@/lib/offline-queue";
import { sucursalSlug } from "@/lib/sucursal";
import { listOperationalNotices } from "@/lib/operational-notices";
import { PosScopeUnavailableError, resolvePosScope } from "@/lib/tenant/pos-scope";

import { cacheOwner, fetchStaffRoster } from "../helpers";
import {
  mapCategory,
  mapInventory,
  mapMenu,
  mapMovement,
  mapOrders,
  mapPayment,
  mapRecipe,
  mapSection,
  mapTable,
  mapTicket,
  type DbRow,
} from "../mappers";
import type { PosSlice, PosState, SyncSlice } from "../types";

const rows = (data: unknown): DbRow[] => (Array.isArray(data) ? (data as DbRow[]) : []);

/** Cada cuánto se vuelven a pedir los datos que casi no cambian (carta, inventario, personal). */
const SLOW_EVERY_MS = 60_000;
/** Cada cuánto se guarda la foto local del turno. */
const CACHE_EVERY_MS = 30_000;
let lastSlowAt = 0;
let lastCacheAt = 0;
let lastSignature = "";
/** Momento del último cambio real en los datos (para espaciar el sondeo). */
let lastChangeAt = Date.now();
/** Fallos seguidos: espacian el sondeo para no martillar un servidor caído. */
let failStreak = 0;
/** Carga compartida en curso (evita pedidos duplicados en paralelo). */
let inflight: { contextKey: string; promise: Promise<void> } | null = null;
let lastContextKey = "";

/** Sondeo cuando el local está en movimiento (algo cambió hace poco). */
const POLL_MIN_MS = 8_000;
/** Sondeo cuando el tiempo real funciona y nada cambia. */
const POLL_MAX_MS = 45_000;

/**
 * Una sola conexión viva por dispositivo.
 *
 * Varias pantallas del mismo equipo (salón, cocina TV…) comparten la misma
 * escucha y el mismo sondeo: con 6 a 10 tablets eso baja mucho el tráfico.
 */
let liveUsers = 0;
let liveStop: (() => void) | null = null;

/**
 * Carga inicial y sincronía en vivo.
 *
 * Es el único punto que trae la foto completa desde la base y la reparte a los
 * demás dominios (salón, carta, pedidos, cocina, caja, inventario).
 */
export const createSyncSlice: PosSlice<SyncSlice> = (set, get) => ({
  tenantScope: sucursalSlug() ?? "",
  loaded: false,
  loading: false,
  error: null,
  syncedAt: 0,
  staff: [],
  operationalNotices: [],
  actor: null,

  setActor: (actor) => set({ actor }),

  subscribeLive: () => {
    liveUsers += 1;
    // Si otra pantalla del mismo equipo ya está escuchando, se comparte.
    if (liveUsers > 1) {
      return () => {
        liveUsers -= 1;
        if (liveUsers <= 0) {
          liveUsers = 0;
          liveStop?.();
          liveStop = null;
        }
      };
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    let poll: ReturnType<typeof setTimeout> | null = null;
    let lastAt = 0;
    let lastHistoryAt = 0;
    let liveOk = false;
    // Los cambios llegan de golpe (una comanda toca varias tablas): se agrupan
    // en una sola recarga para no castigar la red del local.
    const refresh = (force = false) => {
      // Con la app en segundo plano no se gasta red: al volver se refresca.
      if (!force && typeof document !== "undefined" && document.hidden) return;
      if (!force && Date.now() - lastAt < 3000) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        lastAt = Date.now();
        void get().load();
        // Las propinas del día también se ponen al día: el panel del garzón
        // debe reflejar cada cobro apenas ocurre, sin recargar la página.
        if (Date.now() - lastHistoryAt > 10000) {
          lastHistoryAt = Date.now();
          void get().loadHistory();
          void get().loadStaffStats();
        }
        set({ syncedAt: Date.now() });
      }, 350);
    };

    const channel = supabase.channel(`pos-live-${Math.random().toString(36).slice(2, 8)}`);
    for (const table of [
      "orders",
      "order_lines",
      "kitchen_tickets",
      "restaurant_tables",
      "menu_items",
      "payments",
    ]) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        liveOk = true;
        refresh();
      });
    }
    channel.subscribe((status) => {
      liveOk = status === "SUBSCRIBED";
    });

    // El realtime sólo llega si la conexión tiene identidad (admin con correo).
    // El personal con PIN autoriza por cabecera, que el websocket no lleva:
    // para ellos el sondeo es la vía real de actualización.
    //
    // El ritmo se adapta: 8 s mientras el local se mueve, y hasta 45 s cuando
    // nada cambia o el tiempo real está funcionando. Con 6-10 tablets eso
    // evita decenas de consultas por minuto sin datos nuevos.
    const nextDelay = () => {
      const quietMs = Date.now() - lastChangeAt;
      const base = quietMs < 30_000 ? POLL_MIN_MS : Math.min(POLL_MAX_MS, quietMs / 2);
      const delay = liveOk ? Math.max(base, 20_000) : base;
      // Con fallos seguidos se espera el doble cada vez (hasta 2 min).
      if (failStreak > 0) return Math.min(120_000, delay * 2 ** Math.min(failStreak, 4));
      // Un pequeño desfase por equipo para que no consulten todos a la vez.
      return Math.min(POLL_MAX_MS, delay) + Math.random() * 2_000;
    };
    const schedule = () => {
      poll = setTimeout(() => {
        refresh();
        schedule();
      }, nextDelay());
    };
    schedule();

    // Volver a la pestaña o recuperar internet fuerza una puesta al día.
    // Cuando la cola offline logra enviar lo pendiente, se repinta todo.
    setOfflineSyncHandler(() => refresh(true));

    let lastWakeAt = 0;
    const wake = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      // focus + visibilitychange + online llegan juntos: un solo despertar.
      if (Date.now() - lastWakeAt < 2000) return;
      lastWakeAt = Date.now();
      void flushQueue();
      refresh(true);
    };
    if (typeof window !== "undefined") {
      window.addEventListener("online", wake);
      window.addEventListener("focus", wake);
      document.addEventListener("visibilitychange", wake);
    }

    liveStop = () => {
      if (timer) clearTimeout(timer);
      if (poll) clearTimeout(poll);
      setOfflineSyncHandler(null);
      if (typeof window !== "undefined") {
        window.removeEventListener("online", wake);
        window.removeEventListener("focus", wake);
        document.removeEventListener("visibilitychange", wake);
      }
      void supabase.removeChannel(channel);
    };

    return () => {
      liveUsers -= 1;
      if (liveUsers <= 0) {
        liveUsers = 0;
        liveStop?.();
        liveStop = null;
      }
    };
  },

  load: () => {
    const contextKey = `${sucursalSlug() ?? ""}::${cacheOwner()}`;
    // Sólo se comparte una carga del mismo usuario/sucursal. Una respuesta de
    // BDM nunca debe repoblar el store luego de cambiar a otro contexto.
    if (inflight?.contextKey === contextKey) return inflight.promise;
    const promise = runLoadFactory(set, get, contextKey)().finally(() => {
      if (inflight?.promise === promise) inflight = null;
    });
    inflight = { contextKey, promise };
    return promise;
  },
});

const runLoadFactory =
  (
    set: Parameters<PosSlice<SyncSlice>>[0],
    get: Parameters<PosSlice<SyncSlice>>[1],
    contextKey: string,
  ) =>
  async () => {
    const isCurrentContext = () => `${sucursalSlug() ?? ""}::${cacheOwner()}` === contextKey;
    if (!isCurrentContext()) return;
    if (lastContextKey !== contextKey) {
      lastContextKey = contextKey;
      lastSlowAt = 0;
      lastCacheAt = 0;
      lastSignature = "";
      failStreak = 0;
      lastChangeAt = Date.now();
    }

    const cold = !get().loaded;
    // Sin internet no se castiga la pantalla: se conserva lo último conocido y
    // se opera desde la memoria local (modo offline).
    if (isOffline()) {
      if (cold && sucursalSlug()) {
        const cached = readPosCache<Partial<PosState>>(cacheOwner());
        if (cached?.tenantScope === sucursalSlug()) set({ ...cached, loading: false });
      }
      set({
        loading: false,
        loaded: true,
        error: "Sin conexión: trabajando con los datos guardados en este equipo.",
      });
      return;
    }
    // El indicador de carga sólo aparece en el arranque: en las
    // actualizaciones automáticas repintar toda la pantalla es puro gasto.
    if (cold) set({ loading: true, error: null });
    try {
      const scope = await resolvePosScope();
      if (!isCurrentContext()) return;
      const requestedSlug = sucursalSlug();
      if (requestedSlug && scope.sucursalSlug !== requestedSlug) {
        throw new PosScopeUnavailableError();
      }
      // La caché sólo se pinta después de validar el scope server-side y si su
      // sello de sucursal coincide con la sucursal resuelta.
      if (cold) {
        const cached = readPosCache<Partial<PosState>>(cacheOwner());
        if (cached?.tenantScope === scope.sucursalSlug) {
          set({ ...cached, loading: true, error: null, tenantScope: scope.sucursalSlug });
        }
      }
      // Lo que cambia a cada rato (mesas, pedidos, cocina, cobros) se pide
      // siempre; la carta, el inventario y el personal cambian poco y se
      // refrescan cada minuto. Así cada ciclo mueve mucha menos información.
      const slow = cold || Date.now() - lastSlowAt > SLOW_EVERY_MS;
      const prev = get();

      const hot = Promise.all([
        supabase
          .from("restaurant_tables")
          .select("*")
          .eq("tenant_id", scope.tenantId)
          .eq("sucursal_id", scope.sucursalId)
          .order("code"),
        supabase
          .from("orders")
          .select("*")
          .eq("tenant_id", scope.tenantId)
          .eq("sucursal_id", scope.sucursalId)
          .eq("status", "abierta")
          .order("created_at"),
        // Las comandas entregadas siguen a la vista un rato: el garzón necesita
        // ver en verde lo que ya llevó a la mesa durante el turno.
        supabase
          .from("kitchen_tickets")
          .select("*")
          .eq("tenant_id", scope.tenantId)
          .eq("sucursal_id", scope.sucursalId)
          .or(
            `status.neq.entregado,created_at.gte.${new Date(Date.now() - 8 * 3600 * 1000).toISOString()}`,
          )
          .order("created_at"),
        supabase
          .from("payments")
          .select("*")
          .eq("tenant_id", scope.tenantId)
          .eq("sucursal_id", scope.sucursalId)
          .order("created_at", { ascending: false })
          .limit(50),
        supabase
          .from("menu_items")
          .select("*")
          .eq("tenant_id", scope.tenantId)
          .eq("sucursal_id", scope.sucursalId)
          .order("name"),
        listOperationalNotices(),
      ]);

      const slowData = slow
        ? await Promise.all([
            supabase
              .from("sections")
              .select("*")
              .eq("tenant_id", scope.tenantId)
              .eq("sucursal_id", scope.sucursalId)
              .order("sort"),
            supabase
              .from("menu_categories")
              .select("*")
              .eq("tenant_id", scope.tenantId)
              .eq("sucursal_id", scope.sucursalId)
              .order("sort"),
            supabase
              .from("inventory_items")
              .select("*")
              .eq("tenant_id", scope.tenantId)
              .eq("sucursal_id", scope.sucursalId)
              .order("name"),
            supabase
              .from("menu_item_recipes")
              .select("*")
              .eq("tenant_id", scope.tenantId)
              .eq("sucursal_id", scope.sucursalId),
            supabase
              .from("inventory_movements")
              .select("*")
              .eq("tenant_id", scope.tenantId)
              .eq("sucursal_id", scope.sucursalId)
              .order("created_at", { ascending: false })
              .limit(80),
            fetchStaffRoster(scope),
          ])
        : null;

      const [tbl, ord, kt, pay, hotMenu, notices] = await hot;
      if (!isCurrentContext()) return;

      // Sólo las líneas de los pedidos abiertos: antes se descargaba el
      // historial completo de la mesa en cada actualización.
      const openIds = rows(ord.data)
        .map((r) => String((r as Record<string, unknown>)["id"] ?? ""))
        .filter(Boolean);
      const lin = openIds.length
        ? await supabase
            .from("order_lines")
            .select("*")
            .eq("tenant_id", scope.tenantId)
            .eq("sucursal_id", scope.sucursalId)
            .in("order_id", openIds)
            .is("annulled_at", null)
            .order("created_at")
        : { data: [] as DbRow[], error: null };
      if (!isCurrentContext()) return;

      // La carga completa confirma que el servidor responde.
      reportNetwork(true);
      failStreak = 0;

      // Las mesas son lo crítico: si ellas cargan, el salón se muestra aunque
      // otra tabla (secciones, cocina, inventario…) todavía no exista.
      // Sólo el fallo de restaurant_tables bloquea la pantalla.
      if (tbl.error) throw new Error(tbl.error.message);
      if (slowData) lastSlowAt = Date.now();
      const [sec, cat, inv, rec, mov] = slowData ?? [];
      const roster = slowData
        ? (slowData[5] as Awaited<ReturnType<typeof fetchStaffRoster>>)
        : null;
      const sideErrors = [cat, hotMenu, ord, lin, kt, inv, pay]
        .map((r) => r?.error?.message)
        .filter(Boolean) as string[];
      const warn = [sec?.error?.message, ...sideErrors].filter(Boolean).join(" · ");

      const orders = mapOrders(rows(ord.data), rows(lin.data));

      const snapshot = {
        tenantScope: scope.sucursalSlug,
        loaded: true,
        loading: false,
        error: warn || null,
        sections: sec ? rows(sec.data).map(mapSection) : prev.sections,
        tables: rows(tbl.data).map(mapTable),
        categories: cat ? rows(cat.data).map(mapCategory) : prev.categories,
        menu: hotMenu?.data ? rows(hotMenu.data).map(mapMenu) : prev.menu,
        orders,
        tickets: rows(kt.data).map((t) => mapTicket(t, orders)),
        inventory: inv ? rows(inv.data).map(mapInventory) : prev.inventory,
        payments: rows(pay.data).map(mapPayment),
        recipes: rec ? rows(rec.data).map(mapRecipe) : prev.recipes,
        movements: mov ? rows(mov.data).map(mapMovement) : prev.movements,
        staff: roster ?? prev.staff,
        operationalNotices: notices ?? prev.operationalNotices,
      };
      // Si nada cambió desde la última vuelta no se toca el estado: evita
      // que toda la pantalla se vuelva a dibujar cada pocos segundos.
      const signature = JSON.stringify(snapshot);
      if (signature !== lastSignature) {
        if (!isCurrentContext()) return;
        lastSignature = signature;
        lastChangeAt = Date.now();

        set(snapshot);
        // Foto local para el próximo arranque, sin escribir en cada vuelta.
        if (cold || Date.now() - lastCacheAt > CACHE_EVERY_MS) {
          lastCacheAt = Date.now();
          writePosCache(cacheOwner(), snapshot);
        }
      } else if (prev.loading) {
        set({ loading: false, loaded: true });
      }
    } catch (e) {
      if (!isCurrentContext()) return;
      failStreak += 1;
      void import("@/lib/traps").then((t) => t.logFailed("sync_load", e));
      if (e instanceof PosScopeUnavailableError) {
        set({
          loaded: true,
          loading: false,
          error: e.message,
          tenantScope: sucursalSlug() ?? "",
          staff: [],
          operationalNotices: [],
          actor: null,
          sections: [],
          tables: [],
          categories: [],
          menu: [],
          orders: [],
          tickets: [],
          payments: [],
          inventory: [],
          movements: [],
          recipes: [],
        });
        return;
      }
      // Si ya había datos en pantalla no se borran: sólo se avisa del fallo.
      // Un fallo de red además pone la app en modo offline (sigue operando).
      if (isNetworkFailure(e)) {
        reportNetwork(false);
        set({
          loading: false,
          loaded: true,
          error: "Sin conexión: trabajando con los datos guardados en este equipo.",
        });
        return;
      }
      set({
        loading: false,
        loaded: true,
        error: e instanceof Error ? e.message : "Error de conexión",
      });
    }
  };
