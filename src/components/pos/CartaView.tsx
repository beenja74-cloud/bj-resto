import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, X, LayoutGrid, ImageIcon } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { CartaSnake } from "@/components/pos/CartaSnake";
import { CartaCompartir } from "@/components/pos/CartaCompartir";
import { CartaPremios } from "@/components/pos/CartaPremios";
import { CartaAutoservicio } from "@/components/pos/CartaAutoservicio";
import { useAutoservicio } from "@/hooks/pos/use-autoservicio";

import { supabase } from "@/integrations/supabase/client";

import { emitirCupon } from "@/lib/cupones";
import { logoDeCarta } from "@/lib/logo-url";
import { useMarca } from "@/lib/use-marca";
import { formatCLP, type MenuCategory, type MenuItem } from "@/lib/pos-data";
import { STOCK_PHOTOS } from "@/lib/stock-photos";
import {
  accentBg,
  accentSoft,
  animationClass,
  badgeOf,
  brandStyles,
  cornerCard,
  couponCode,
  pageBackgroundStyle,
  pageOverlayStyle,
  greetingNow,
  LOADING_CARTA_THEME,
  useCartaTheme,
  socialLinks,
  reviewHref,
} from "@/lib/carta-theme";

function demoPhotoFallback(name: string, index: number): string | null {
  if (typeof window === "undefined" || !/demo|qa|prueba/i.test(window.location.href)) return null;
  const normalized = name.toLowerCase();
  const keywordIndex = normalized.includes("hamburg")
    ? 3
    : normalized.includes("pasta")
      ? 1
      : normalized.includes("tabla") || normalized.includes("empan")
        ? 2
        : normalized.includes("café") ||
            normalized.includes("bebida") ||
            normalized.includes("limonada")
          ? 0
          : index % STOCK_PHOTOS.length;
  return STOCK_PHOTOS[keywordIndex]?.url ?? null;
}

/**
 * Carta pública del local. Es el mismo componente que ve el cliente en
 * `/carta` y el que se dibuja en la vista previa de «Carta y QR», así la
 * previsualización nunca se desincroniza de lo que el cliente recibe.
 *
 * `refreshKey` fuerza una recarga desde la base (botón «Actualizar»); la carta
 * además se sondea sola cada minuto.
 */
export function CartaView({
  refreshKey = 0,
  layout = "auto",
}: {
  refreshKey?: number;
  /** «auto» detecta el ancho real; la vista previa fuerza móvil o escritorio. */
  layout?: "auto" | "mobile" | "desktop";
}) {
  const isMobile = useIsMobile();
  const marca = useMarca();

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [logoError, setLogoError] = useState(false);
  const [state, setState] = useState<"cargando" | "listo" | "error">("cargando");
  const [updated, setUpdated] = useState<string>("");
  const [detail, setDetail] = useState<string>("");
  const [retry, setRetry] = useState(0);
  // Personalización compartida del local (colores, animación, mensajes).
  const theme = useCartaTheme(refreshKey);

  useEffect(() => {
    setLogoError(false);
  }, [marca.logoUrl, theme.logo_url]);

  useEffect(() => {
    let alive = true;

    async function fetchCarta() {
      // La carta pública se lee de vistas sin datos internos (costos, etc.).
      let cat = await supabase
        .from("menu_public_categories")
        .select("id,name,sort")
        .order("sort")
        .limit(500);
      if (cat.error) {
        cat = await supabase
          .from("menu_categories")
          .select("id,name,sort")
          .order("sort")
          .limit(500);
      }
      // Cada migración pendiente quita columnas: se prueba de la carta más
      // completa a la más básica, para no dejar al cliente sin ver nada.
      const intentos = [
        "id,name,category_id,price,available,image_url,description,details,variants,badge",
        "id,name,category_id,price,available,image_url,description,details,variants",
        "id,name,category_id,price,available,image_url,description",
        "id,name,category_id,price,available",
      ];
      let itm: { data: unknown[] | null; error: unknown } = { data: null, error: null };
      for (const cols of intentos) {
        // `limit` explícito: sin él la base entrega sólo las primeras 1000
        // filas y la carta parecía terminarse antes de tiempo.
        itm = await supabase.from("menu_public_items").select(cols).order("name").limit(5000);
        if (itm.error) {
          itm = await supabase.from("menu_items").select(cols).order("name").limit(5000);
        }
        if (!itm.error) break;
      }

      if (!alive) return;
      if (cat.error || itm.error) {
        const err = (cat.error ?? itm.error) as { message?: string } | null;
        setDetail(err?.message ?? "Error de conexión");
        setState("error");
        return;
      }

      setCategories((cat.data ?? []) as MenuCategory[]);
      setItems(
        ((itm.data ?? []) as Record<string, unknown>[]).map((r, index) => ({
          id: r["id"] as string,
          name: r["name"] as string,
          categoryId: (r["category_id"] as string) ?? "",
          price: r["price"] as number,
          station: "cocina",
          available: r["available"] as boolean,
          modifiers: [],
          imageUrl:
            (r["image_url"] as string) ?? demoPhotoFallback((r["name"] as string) ?? "", index),
          description: (r["description"] as string) ?? null,
          details: (r["details"] as string) ?? null,
          variants: Array.isArray(r["variants"]) ? (r["variants"] as MenuItem["variants"]) : [],
          badge: (r["badge"] as string) ?? null,
        })),
      );

      setDetail("");
      setUpdated(new Date().toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" }));
      setState("listo");
    }

    void fetchCarta();
    const id = setInterval(() => {
      if (!document.hidden) void fetchCarta();
    }, 60000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [retry, refreshKey]);

  // Mesa del QR (?mesa=4): se lee tras hidratar para no romper el SSR.
  const [mesa, setMesa] = useState("");
  useEffect(() => {
    const m = new URLSearchParams(window.location.search).get("mesa") ?? "";
    setMesa(m.trim().slice(0, 12));
  }, []);

  // Tarjeta rasca-y-gana del pie: se revela al tocarla. El código queda
  // registrado en la base para que la caja pueda validarlo una sola vez.
  const [cupon, setCupon] = useState(false);
  const [cuponCodigo, setCuponCodigo] = useState("");
  const [cuponAviso, setCuponAviso] = useState("");

  async function revelarCupon() {
    setCupon(true);
    setCuponAviso("");
    const local = couponCode(theme.coupon_code_prefix);
    const emitido = await emitirCupon(local, mesa);
    if (!emitido) {
      // Sin registro en la base el código no sirve en caja: no se muestra uno falso.
      setCuponCodigo("");
      setCuponAviso("No pudimos registrar tu regalo. Pídelo en caja mostrando esta pantalla.");
      return;
    }
    setCuponCodigo(emitido.codigo);
    if (emitido.yaEmitido && emitido.codigo !== local) {
      setCuponAviso("Esta mesa ya tiene su regalo de hoy: usa este código 😉");
    }
  }

  // Saludo según la hora local del cliente (solo tras hidratar, para evitar
  // diferencias entre el HTML del servidor y el del navegador).
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const saludo = hydrated ? greetingNow(theme) : theme.greeting;

  // El saludo aparece flotando un momento, sin tapar la carta: entra suave,
  // se puede cerrar y se retira solo a los 9 segundos.
  const [saludoVisible, setSaludoVisible] = useState(false);
  const [saludoSaliendo, setSaludoSaliendo] = useState(false);
  useEffect(() => {
    if (!hydrated || !saludo) return;
    const abrir = setTimeout(() => setSaludoVisible(true), 500);
    const irse = setTimeout(() => setSaludoSaliendo(true), 9000);
    const cerrar = setTimeout(() => setSaludoVisible(false), 9400);
    return () => {
      clearTimeout(abrir);
      clearTimeout(irse);
      clearTimeout(cerrar);
    };
  }, [hydrated, saludo]);

  function cerrarSaludo() {
    setSaludoSaliendo(true);
    setTimeout(() => setSaludoVisible(false), 300);
  }

  const grupos = useMemo(
    () =>
      [
        ...categories.map((c) => ({ id: c.id, name: c.name })),
        ...(items.some((i) => !i.categoryId) ? [{ id: "", name: "Otros" }] : []),
      ].filter((g) => items.some((i) => (i.categoryId || "") === g.id)),
    [categories, items],
  );

  // Buscador: al escribir se ignoran las secciones y se muestran las
  // coincidencias de toda la carta.
  const [busqueda, setBusqueda] = useState("");
  const q = busqueda.trim().toLowerCase();
  const coincide = useCallback(
    (i: MenuItem) =>
      !q ||
      i.name.toLowerCase().includes(q) ||
      (i.description ?? "").toLowerCase().includes(q) ||
      (i.details ?? "").toLowerCase().includes(q),
    [q],
  );
  const itemsPorGrupo = useMemo(
    () =>
      new Map(
        grupos.map((g) => [
          g.id,
          items.filter((i) => (i.categoryId || "") === g.id && coincide(i)),
        ]),
      ),
    [grupos, items, coincide],
  );
  const itemsDe = (id: string) => itemsPorGrupo.get(id) ?? [];

  // Por defecto se muestra la carta COMPLETA (todas las secciones, una tras
  // otra): antes se abría en la primera sección y el cliente creía que la
  // carta terminaba ahí. El botón «Ver por secciones» vuelve al modo de una
  // sección a la vez.
  const [seccion, setSeccion] = useState<string>("__todo");
  const anchoMobil = layout === "auto" ? isMobile : layout === "mobile";
  const porSecciones = seccion !== "__todo";
  const seccionActiva = grupos.some((g) => g.id === seccion) ? seccion : (grupos[0]?.id ?? null);
  const visibles = q
    ? grupos.filter((g) => itemsDe(g.id).length > 0)
    : porSecciones
      ? grupos.filter((g) => g.id === seccionActiva)
      : grupos;
  const sinResultados = q.length > 0 && visibles.length === 0 && state === "listo";
  const totalItems = items.length;

  // Cómo se ven los productos: tarjeta (foto chica) o foto grande.
  const [vista, setVista] = useState<"tarjeta" | "foto">("tarjeta");
  const gridClass =
    vista === "foto"
      ? `grid gap-4 ${anchoMobil ? "" : "sm:grid-cols-2 lg:grid-cols-3"}`
      : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";
  const vistas = [
    { id: "tarjeta" as const, label: "Tarjetas", icon: <LayoutGrid className="size-3.5" /> },
    { id: "foto" as const, label: "Fotos grandes", icon: <ImageIcon className="size-3.5" /> },
  ];

  const brand = brandStyles(theme);
  // El logo del local tiene prioridad; si está vacío, se usa el logo global
  // configurado por el equipo dueño del servicio.
  const logoUrl = !logoError ? logoDeCarta(theme.logo_url, marca.logoUrl) : "";

  // Autoservicio: el comensal elige mesa y pide desde su teléfono.
  const auto = useAutoservicio(theme);
  const puedePedir =
    theme.selfservice_enabled && auto.modo && auto.registrado && Boolean(auto.mesa);

  const fondo = pageBackgroundStyle(theme);
  const velo = pageOverlayStyle(theme);

  // Mientras no termina la consulta de tema no mostramos nombres, logos,
  // saludos ni placeholders de negocio. El cliente ve únicamente el fondo,
  // evitando el parpadeo de "Nuestra carta" o mensajes de otra sucursal.
  if (theme === LOADING_CARTA_THEME) {
    return (
      <div
        aria-busy="true"
        aria-label="Cargando"
        className="min-h-screen bg-canvas"
        style={fondo ?? undefined}
      />
    );
  }

  return (
    <div
      style={fondo ?? undefined}
      className={`carta-apple min-h-screen text-ink transition-opacity duration-300 ${fondo ? "" : "bg-canvas"}`}
    >
      {velo && <div aria-hidden className="pointer-events-none fixed inset-0 -z-10" style={velo} />}
      {theme.cover_url && (
        <img
          src={theme.cover_url}
          alt={theme.title || "Portada del local"}
          decoding="async"
          fetchPriority="high"
          className="h-36 w-full border-b-2 border-ink object-cover sm:h-52"
        />
      )}
      <header className="relative overflow-hidden border-b-2 border-ink bg-card">
        {theme.header_bg_url && (
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <img
              src={theme.header_bg_url}
              alt=""
              decoding="async"
              className="size-full scale-110 object-cover"
              style={{ filter: `blur(${theme.header_blur}px)` }}
            />
            <div className="absolute inset-0 bg-card/55" />
          </div>
        )}
        <div className="relative mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-5 sm:px-6">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={theme.title || "Logo del local"}
              decoding="async"
              onError={() => setLogoError(true)}
              className="size-11 shrink-0 rounded-xl border-2 border-ink bg-card object-contain"
            />
          ) : (
            <div
              style={brand?.solid}
              className={`relative grid size-11 shrink-0 place-items-center rounded-xl border-2 border-ink font-display text-lg font-bold ${brand ? "" : accentBg[theme.accent]}`}
            >
              <span>{theme.emoji || "🍽️"}</span>
              {theme.sparkles && (
                <>
                  <span
                    aria-hidden
                    className="carta-dulce pointer-events-none absolute -right-2 -top-3 text-sm"
                  >
                    ✨
                  </span>
                  <span
                    aria-hidden
                    className="carta-dulce pointer-events-none absolute -left-3 -bottom-2 text-sm"
                    style={{ animationDelay: "1.2s" }}
                  >
                    🍬
                  </span>
                </>
              )}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="font-display text-xl font-semibold sm:text-2xl">
              {theme.title || "Nuestra carta"}
            </h1>
            <p className="text-[11px] text-ink/55">
              {theme.tagline
                ? theme.tagline
                : `Precios en pesos · ${state === "listo" ? `actualizada ${updated}` : "cargando…"}`}
            </p>
          </div>
          {theme.header_badge && (
            <span
              style={brand?.soft}
              className={`ml-auto rounded-lg border-2 border-ink px-2.5 py-1 text-[11px] font-semibold ${brand ? "" : "bg-lime/40"}`}
            >
              {theme.header_badge}
            </span>
          )}
        </div>
      </header>

      {/* Saludo flotante: un guiño cálido que no tapa la carta y se puede cerrar. */}
      {saludo && saludoVisible && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-10 z-40 flex justify-center px-4 sm:px-6"
        >
          <div
            style={brand?.soft}
            className={`carta-saludo pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl border-2 border-ink px-4 py-2.5 shadow-[var(--shadow-pop)] backdrop-blur ${brand ? "" : accentSoft[theme.accent]} ${saludoSaliendo ? "carta-saludo-sale" : ""}`}
          >
            <span aria-hidden className="carta-anim-flotar text-lg leading-none">
              {theme.emoji || "🍽️"}
            </span>
            <p className="min-w-0 font-display text-sm font-semibold leading-snug">
              {saludo}
              {mesa && (
                <span className="block text-[11px] font-medium text-ink/65">
                  Mesa {mesa} · ya estamos con ustedes 💛
                </span>
              )}
            </p>
            <button
              onClick={cerrarSaludo}
              aria-label="Cerrar saludo"
              className="ml-auto shrink-0 rounded-full p-1 text-ink/50 transition-colors hover:bg-ink/10 hover:text-ink"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}

      {grupos.length > 0 && (
        <nav className="sticky top-0 z-20 border-b-2 border-ink bg-card/95 backdrop-blur">
          <div className="mx-auto max-w-5xl px-4 py-2.5 sm:px-6">
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink/40" />
              <input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar un plato o bebida…"
                aria-label="Buscar en la carta"
                className="w-full rounded-full border-2 border-ink bg-canvas py-2 pl-8 pr-8 text-sm"
              />
              {busqueda && (
                <button
                  onClick={() => setBusqueda("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-ink/50"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
            {!q && (
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => setSeccion("__todo")}
                  className={`rounded-full border-2 border-ink px-3 py-1.5 text-xs font-semibold transition-colors ${
                    porSecciones ? "bg-canvas hover:bg-butter/50" : "bg-ink text-card"
                  }`}
                >
                  Carta completa
                  <span className={`ml-1.5 ${porSecciones ? "text-ink/45" : "opacity-70"}`}>
                    {totalItems}
                  </span>
                </button>
                {grupos.length > 1 && (
                  <button
                    onClick={() => setSeccion(grupos[0]?.id ?? "")}
                    className={`rounded-full border-2 border-ink px-3 py-1.5 text-xs font-semibold transition-colors ${
                      porSecciones ? "bg-ink text-card" : "bg-canvas hover:bg-butter/50"
                    }`}
                  >
                    Ver por secciones
                  </button>
                )}
                <div className="ml-auto flex gap-1.5">
                  {vistas.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => setVista(v.id)}
                      aria-pressed={vista === v.id}
                      title={v.label}
                      className={`inline-flex items-center gap-1 rounded-full border-2 border-ink px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                        vista === v.id ? "bg-ink text-card" : "bg-canvas hover:bg-butter/50"
                      }`}
                    >
                      {v.icon}
                      <span className="hidden sm:inline">{v.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {grupos.length > 1 && !q && (
              <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {grupos.map((g) => {
                  const activo = porSecciones && g.id === seccionActiva;
                  return (
                    <button
                      key={g.id || "otros"}
                      onClick={() => setSeccion(g.id)}
                      className={`shrink-0 rounded-full border-2 border-ink px-3 py-1.5 text-xs font-semibold transition-colors ${
                        activo ? "bg-ink text-card" : "bg-canvas hover:bg-butter/50"
                      }`}
                    >
                      {g.name}
                      <span className={`ml-1.5 ${activo ? "opacity-70" : "text-ink/45"}`}>
                        {items.filter((i) => (i.categoryId || "") === g.id).length}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </nav>
      )}

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
        {/* Acceso visible al autoservicio: siempre arriba de la carta. */}
        {theme.selfservice_enabled && state === "listo" && (
          <section
            style={brand?.soft}
            className={`mb-6 flex flex-wrap items-center gap-3 border-2 border-ink bg-card p-4 ${cornerCard[theme.corner]}`}
          >
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-base font-bold">
                {theme.selfservice_title || "Pide desde tu mesa"}
              </h2>
              <p className="mt-0.5 text-xs text-ink/60">
                {auto.mesa
                  ? `Estás pidiendo en ${auto.mesaActual?.tag ?? `mesa ${auto.mesa}`}.`
                  : theme.selfservice_note ||
                    "Arma tu pedido y el local lo confirma antes de prepararlo."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                // Abre la ventana flotante al instante, sin bajar la carta.
                auto.activar();
              }}
              className="rounded-xl border-2 border-ink bg-lime px-5 py-2.5 text-sm font-bold text-lime-foreground transition hover:-translate-y-px"
            >
              🛎️ Pedido autoservicio
            </button>
          </section>
        )}

        {state === "error" && (
          <div className="rounded-xl border-2 border-ink bg-coral/25 px-4 py-3 text-sm font-semibold">
            <p>No pudimos cargar la carta. Vuelve a intentarlo en unos segundos.</p>
            {detail && <p className="mt-1 text-[11px] font-normal text-ink/60">{detail}</p>}
            <button
              onClick={() => {
                setState("cargando");
                setRetry((n) => n + 1);
              }}
              className="mt-2 rounded-lg border-2 border-ink bg-card px-3 py-1 text-xs font-semibold"
            >
              Reintentar
            </button>
          </div>
        )}

        {state === "listo" && grupos.length === 0 && (
          <p className="rounded-xl border-2 border-dashed border-ink/40 p-8 text-center text-sm text-ink/55">
            La carta aún no tiene productos publicados.
          </p>
        )}

        {sinResultados && (
          <p className="rounded-xl border-2 border-dashed border-ink/40 p-8 text-center text-sm text-ink/55">
            No encontramos «{busqueda}» en la carta.
          </p>
        )}

        {visibles.map((g) => (
          <section key={g.id || "otros"} className="mb-10 scroll-mt-20">
            <h2 className="mb-4 border-b-2 border-ink pb-2 font-display text-lg font-semibold uppercase tracking-[0.14em]">
              {g.name}
            </h2>
            <div className={gridClass}>
              {itemsDe(g.id).map((item, idx) => (
                <article
                  key={item.id}
                  style={{ animationDelay: `${Math.min(idx, 8) * 60}ms` }}
                  className={`pop group border-2 border-ink bg-card ${
                    vista === "foto" ? "flex flex-col gap-3 p-3" : "flex gap-3 p-3"
                  } ${cornerCard[theme.corner]} ${animationClass[theme.animation]} ${
                    item.available ? "" : "opacity-60"
                  }`}
                >
                  {item.imageUrl ? (
                    <div
                      className={`shrink-0 overflow-hidden rounded-xl border-2 border-ink ${
                        vista === "foto" ? "aspect-[4/3] w-full" : "size-16"
                      }`}
                    >
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        className="size-full object-cover transition-transform duration-300 ease-out will-change-transform group-hover:scale-125 group-focus-within:scale-125 group-active:scale-125"
                      />
                    </div>
                  ) : (
                    <div
                      className={`grid shrink-0 place-items-center rounded-xl border-2 border-dashed border-ink/40 bg-butter/30 text-[9px] uppercase tracking-[0.14em] text-ink/40 ${
                        vista === "foto" ? "aspect-[4/3] w-full" : "size-16"
                      }`}
                    >
                      Sin foto
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="min-w-0 flex-1 break-words font-display text-sm font-semibold">
                        {item.name}
                      </h3>
                      <span className="max-w-[42%] shrink-0 text-right font-display text-base font-bold">
                        {formatCLP(item.price)}
                      </span>
                    </div>
                    {item.description && (
                      <p className="mt-1 line-clamp-2 text-pretty text-xs text-ink/60">
                        {item.description}
                      </p>
                    )}
                    {item.details && (
                      <details className="mt-2 text-xs">
                        <summary className="cursor-pointer font-semibold text-ink/70">
                          Ver detalle del plato
                        </summary>
                        <p className="mt-1 whitespace-pre-line text-pretty text-ink/60">
                          {item.details}
                        </p>
                      </details>
                    )}
                    {item.variants.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {item.variants.map((v) => (
                          <li
                            key={v.id}
                            className="flex items-baseline justify-between gap-2 rounded-lg border-2 border-ink/15 bg-canvas px-2 py-1 text-[11px]"
                          >
                            <span className="min-w-0">
                              <span className="font-semibold">{v.name}</span>
                              {v.note && <span className="text-ink/50"> · {v.note}</span>}
                            </span>
                            <span className="shrink-0 font-display font-bold">
                              {formatCLP(v.price)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {puedePedir && item.available && (
                        <button
                          type="button"
                          onClick={() => auto.agregar(item)}
                          className="rounded-full border-2 border-ink bg-lime px-2.5 py-0.5 text-[11px] font-bold text-lime-foreground transition hover:-translate-y-px"
                        >
                          + Agregar
                        </button>
                      )}
                      <span
                        className={`inline-block rounded-full border-2 border-ink px-2 py-0.5 text-[10px] font-bold ${
                          item.available
                            ? "bg-lime text-lime-foreground"
                            : "bg-coral text-coral-foreground"
                        }`}
                      >
                        {item.available ? "Disponible" : "Agotado"}
                      </span>
                      {badgeOf(item.badge) && (
                        <span
                          style={brand?.soft}
                          className={`inline-block rounded-full border-2 border-ink px-2 py-0.5 text-[10px] font-bold ${brand ? "" : accentSoft[theme.accent]}`}
                        >
                          <span aria-hidden>{badgeOf(item.badge)!.icon}</span>{" "}
                          {badgeOf(item.badge)!.label}
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}

        {state === "listo" && visibles.length > 0 && !q && (
          <p className="mb-8 text-center text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/45">
            {porSecciones
              ? "Toca otra sección arriba para seguir viendo la carta"
              : `Fin de la carta · ${totalItems} productos`}
          </p>
        )}

        {theme.selfservice_enabled && state === "listo" && (
          <div id="autoservicio" className="scroll-mt-4">
            <CartaAutoservicio
              theme={theme}
              estado={auto}
              cornerClass={cornerCard[theme.corner]}
              brandSoft={brand?.soft}
            />
          </div>
        )}

        {state === "listo" && (
          <CartaPremios
            theme={theme}
            mesa={mesa}
            cornerClass={cornerCard[theme.corner]}
            brandSoft={brand?.soft}
          />
        )}

        {theme.coupon_enabled && state === "listo" && (
          <section className="mt-2">
            <button
              type="button"
              onClick={() => void revelarCupon()}
              aria-expanded={cupon}
              style={cupon ? brand?.soft : undefined}
              className={`w-full border-2 border-dashed border-ink p-5 text-center transition ${
                cornerCard[theme.corner]
              } ${cupon ? (brand ? "" : accentSoft[theme.accent]) : "bg-card hover:bg-butter/40"}`}
            >
              {cupon ? (
                <>
                  <p className="text-3xl leading-none" aria-hidden>
                    {theme.coupon_emoji || "🎁"}
                  </p>
                  <p className="mt-1 font-display text-base font-bold">
                    {theme.coupon_reward || "¡Tienes una sorpresa!"}
                  </p>
                  {cuponCodigo && (
                    <>
                      <p className="mt-2 inline-block rounded-lg border-2 border-ink bg-card px-3 py-1 font-mono text-sm font-bold tracking-[0.2em]">
                        {cuponCodigo}
                      </p>
                      <p className="mt-1 text-[11px] text-ink/60">
                        Tu código único · muéstralo en caja
                      </p>
                    </>
                  )}
                  {cuponAviso && <p className="mt-1 text-[11px] text-ink/60">{cuponAviso}</p>}
                  {theme.coupon_note && (
                    <p className="mt-1 text-[11px] text-ink/60">{theme.coupon_note}</p>
                  )}
                </>
              ) : (
                <>
                  <p className="text-3xl leading-none" aria-hidden>
                    {theme.coupon_emoji || "🎁"}
                  </p>
                  <p className="mt-1 font-display text-base font-bold">
                    {theme.coupon_title || "Toca para descubrir tu sorpresa"}
                  </p>
                  <p className="mt-1 text-[11px] text-ink/55">Raspa aquí 👆</p>
                </>
              )}
            </button>
          </section>
        )}
        {theme.game_enabled && state === "listo" && <CartaSnake titulo={theme.game_title} />}
        {state === "listo" && (
          <CartaCompartir
            theme={theme}
            brandSoft={brand?.soft}
            cornerClass={cornerCard[theme.corner]}
          />
        )}
      </main>

      <footer className="border-t-2 border-ink bg-card px-4 py-6 text-center text-[11px] text-ink/50">
        {theme.footer && (
          <p className="mb-2 font-display text-sm font-semibold text-ink/80">{theme.footer}</p>
        )}
        {theme.review_always && reviewHref(theme) && (
          <p className="mb-3">
            <a
              href={reviewHref(theme) ?? "#"}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-butter px-4 py-1.5 text-xs font-bold text-ink transition hover:-translate-y-px"
            >
              <span aria-hidden>⭐</span> Déjanos 5 estrellas en Google
            </a>
          </p>
        )}
        {socialLinks(theme).length > 0 && (
          <nav aria-label="Redes sociales" className="mb-3 flex flex-wrap justify-center gap-2">
            {socialLinks(theme).map((s) => (
              <a
                key={s.key}
                href={s.href}
                target="_blank"
                rel="noreferrer"
                className="rounded-full border-2 border-ink bg-canvas px-3 py-1 text-xs font-semibold text-ink transition hover:bg-ink hover:text-canvas"
              >
                <span aria-hidden>{s.icon}</span> {s.label}
              </a>
            ))}
          </nav>
        )}
        {theme.footer_note}
      </footer>
    </div>
  );
}
