import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  X,
  LayoutGrid,
  ImageIcon,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  Plus,
  ShoppingCart,
  UserRound,
  Utensils,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useIsMobile } from "@/hooks/use-mobile";
import { CartaSnake } from "@/components/pos/CartaSnake";
import { CartaCompartir } from "@/components/pos/CartaCompartir";
import { CartaPremios } from "@/components/pos/CartaPremios";
import { CartaAutoservicio } from "@/components/pos/CartaAutoservicio";
import { ClienteClubRegistro } from "@/components/public/ClienteClubRegistro";
import { BdmPublicOrderModal } from "@/components/public/BdmPublicOrderModal";
import { useAutoservicio } from "@/hooks/pos/use-autoservicio";

import { supabase } from "@/integrations/supabase/client";

import { emitirCupon } from "@/lib/cupones";
import { resolveBdmToteatImageUrl } from "@/lib/bdm-toteat-assets";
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
  socialHref,
  reviewHref,
} from "@/lib/carta-theme";
import {
  addPublicOrderLine,
  readPublicOrderCart,
  removePublicOrderLine,
  writePublicOrderCart,
  type PublicOrderCartLine,
} from "@/lib/public-order-cart";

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

function cartaSectionId(id: string): string {
  return `carta-section-${encodeURIComponent(id || "sin-categoria")}`;
}

function mapCartaItems(rows: Record<string, unknown>[], isBdm = false): MenuItem[] {
  return rows.map((r, index) => ({
    id: r["id"] as string,
    name: r["name"] as string,
    categoryId: (r["category_id"] as string) ?? "",
    price: r["price"] as number,
    station: r["station"] === "barra" ? "barra" : "cocina",
    available: r["available"] as boolean,
    modifiers: [],
    imageUrl:
      (isBdm
        ? resolveBdmToteatImageUrl(r["image_url"] as string | null)
        : (r["image_url"] as string)) ?? demoPhotoFallback((r["name"] as string) ?? "", index),
    description: (r["description"] as string) ?? null,
    details: (r["details"] as string) ?? null,
    variants: Array.isArray(r["variants"]) ? (r["variants"] as MenuItem["variants"]) : [],
    badge: (r["badge"] as string) ?? null,
  }));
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
  sucursal,
}: {
  refreshKey?: number;
  /** «auto» detecta el ancho real; la vista previa fuerza móvil o escritorio. */
  layout?: "auto" | "mobile" | "desktop";
  sucursal?: string;
}) {
  const isMobile = useIsMobile();
  const marca = useMarca();
  const isBdm = sucursal === "bdm-lounge";

  const [mostrarIrArriba, setMostrarIrArriba] = useState(false);
  useEffect(() => {
    const actualizarVisibilidad = () => setMostrarIrArriba(window.scrollY > 480);
    actualizarVisibilidad();
    window.addEventListener("scroll", actualizarVisibilidad, { passive: true });
    return () => window.removeEventListener("scroll", actualizarVisibilidad);
  }, []);

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [logoError, setLogoError] = useState(false);
  const [state, setState] = useState<"cargando" | "listo" | "error">("cargando");
  const [updated, setUpdated] = useState<string>("");
  const [detail, setDetail] = useState<string>("");
  const [retry, setRetry] = useState(0);
  const [retiroAbierto, setRetiroAbierto] = useState(false);
  const [retiroEnviado, setRetiroEnviado] = useState(false);
  // Personalización compartida del local (colores, animación, mensajes).
  const theme = useCartaTheme(refreshKey);

  useEffect(() => {
    setLogoError(false);
  }, [marca.logoUrl, theme.logo_url]);

  useEffect(() => {
    let alive = true;

    async function fetchCarta() {
      // El encabezado x-pos-sucursal depende de que el gateway propague el
      // contexto de la petición. Esta RPC recibe el slug de forma explícita,
      // por lo que la carta de BDM no queda vacía aunque la vista pública no
      // resuelva el tenant desde los headers.
      if (sucursal) {
        const { data: explicitData, error: explicitError } = await supabase.rpc(
          "pos_carta_publica",
          {
            p_sucursal_slug: sucursal,
          },
        );
        const payload = explicitData as { categories?: unknown[]; items?: unknown[] } | null;
        if (!explicitError && Array.isArray(payload?.categories) && Array.isArray(payload?.items)) {
          if (!alive) return;
          setCategories(payload.categories as MenuCategory[]);
          setItems(mapCartaItems(payload.items as Record<string, unknown>[], isBdm));
          setDetail("");
          setUpdated(
            new Date().toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" }),
          );
          setState("listo");
          return;
        }
      }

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
        "id,name,category_id,price,available,image_url,description,details,variants,badge,station",
        "id,name,category_id,price,available,image_url,description,details,variants,station",
        "id,name,category_id,price,available,image_url,description,station",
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
      setItems(mapCartaItems((itm.data ?? []) as Record<string, unknown>[], isBdm));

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
  }, [isBdm, retry, refreshKey, sucursal]);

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
  const [activeCategory, setActiveCategory] = useState("");
  const anchoMobil = layout === "auto" ? isMobile : layout === "mobile";
  const porSecciones = seccion !== "__todo";
  const seccionActiva = grupos.some((g) => g.id === seccion) ? seccion : (grupos[0]?.id ?? null);
  const selectedCategory = porSecciones
    ? seccionActiva
    : grupos.some((g) => g.id === activeCategory)
      ? activeCategory
      : null;
  const seleccionarCategoria = (id: string) => {
    setActiveCategory(id);
    if (porSecciones) {
      setSeccion(id);
      return;
    }
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth";
    document.getElementById(cartaSectionId(id))?.scrollIntoView({ behavior, block: "start" });
  };
  const visibles = q
    ? grupos.filter((g) => itemsDe(g.id).length > 0)
    : porSecciones
      ? grupos.filter((g) => g.id === seccionActiva)
      : grupos;
  const visibleSectionKey = JSON.stringify(visibles.map((g) => g.id));
  useEffect(() => {
    if (!isBdm || typeof IntersectionObserver === "undefined") return;
    const sectionIds = JSON.parse(visibleSectionKey) as string[];
    const sections = sectionIds
      .map((id) => document.getElementById(cartaSectionId(id)))
      .filter((node): node is HTMLElement => node instanceof HTMLElement);
    if (sections.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        const id = first?.target.getAttribute("data-carta-category");
        if (id !== null && id !== undefined) setActiveCategory(id);
      },
      { rootMargin: "-132px 0px -66% 0px", threshold: 0 },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [isBdm, visibleSectionKey]);
  const sinResultados = q.length > 0 && visibles.length === 0 && state === "listo";
  const totalItems = items.length;

  // Cómo se ven los productos: tarjeta (foto chica) o foto grande.
  const [vista, setVista] = useState<"tarjeta" | "foto" | "compacta">("tarjeta");
  useEffect(() => {
    if (isBdm) {
      setVista("foto");
      return;
    }
    const saved = window.localStorage.getItem("carta-vista") as typeof vista | null;
    const initial =
      theme.display_mode === "fotos"
        ? "foto"
        : theme.display_mode === "compacta"
          ? "compacta"
          : "tarjeta";
    setVista(saved === "tarjeta" || saved === "foto" || saved === "compacta" ? saved : initial);
  }, [isBdm, theme.display_mode]);
  const cambiarVista = (next: typeof vista) => {
    setVista(next);
    try {
      window.localStorage.setItem("carta-vista", next);
    } catch {
      /* preferencias opcionales */
    }
  };
  const gridClass =
    vista === "foto"
      ? `grid gap-4 ${anchoMobil ? "" : "sm:grid-cols-2 lg:grid-cols-3"}`
      : vista === "compacta"
        ? "grid gap-2"
        : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";
  const vistas = [
    { id: "tarjeta" as const, label: "Tarjetas", icon: <LayoutGrid className="size-3.5" /> },
    { id: "foto" as const, label: "Fotos grandes", icon: <ImageIcon className="size-3.5" /> },
    { id: "compacta" as const, label: "Compacta", icon: <span aria-hidden>≡</span> },
  ];

  const brand = brandStyles(theme);
  // El logo del local tiene prioridad; si está vacío, se usa el logo global
  // configurado por el equipo dueño del servicio.
  const logoUrl = !logoError
    ? isBdm
      ? logoDeCarta(theme.logo_url, null)
      : logoDeCarta(theme.logo_url, marca.logoUrl)
    : "";

  // Autoservicio: el comensal elige mesa y pide desde su teléfono.
  const auto = useAutoservicio(theme);
  const puedePedir =
    theme.selfservice_enabled && auto.modo && auto.registrado && Boolean(auto.mesa);

  const [pedidoPublico, setPedidoPublico] = useState<PublicOrderCartLine[]>([]);
  const [pedidoPublicoListo, setPedidoPublicoListo] = useState(false);
  const [pedidoFormularioAbierto, setPedidoFormularioAbierto] = useState(false);

  useEffect(() => {
    if (!isBdm || !sucursal) {
      setPedidoPublico([]);
      setPedidoPublicoListo(false);
      return;
    }
    setPedidoPublicoListo(false);
    setPedidoPublico(readPublicOrderCart(sucursal));
    setPedidoPublicoListo(true);
  }, [isBdm, sucursal]);

  useEffect(() => {
    if (!isBdm || !sucursal || !pedidoPublicoListo || state !== "listo") return;
    const resolved = pedidoPublico.map((line) => {
      const normalizedName = line.name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase("es-CL");
      const item =
        (line.productId ? items.find((candidate) => candidate.id === line.productId) : undefined) ??
        items.find(
          (candidate) =>
            candidate.name
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .toLocaleLowerCase("es-CL") === normalizedName,
        );
      return item
        ? {
            ...line,
            productId: item.id,
            name: item.name,
            unitPrice: item.price,
            available: item.available,
          }
        : { ...line, available: false };
    });
    const changed = resolved.some(
      (line, index) =>
        line.productId !== pedidoPublico[index]?.productId ||
        line.name !== pedidoPublico[index]?.name ||
        line.unitPrice !== pedidoPublico[index]?.unitPrice ||
        line.available !== pedidoPublico[index]?.available,
    );
    if (changed) {
      setPedidoPublico(resolved);
      writePublicOrderCart(sucursal, resolved);
    }
  }, [isBdm, items, pedidoPublico, pedidoPublicoListo, state, sucursal]);

  const lineasPedidoPublico = useMemo(
    () =>
      pedidoPublico.map((line) => {
        const normalizedName = line.name
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLocaleLowerCase("es-CL");
        const item =
          (line.productId
            ? items.find((candidate) => candidate.id === line.productId)
            : undefined) ??
          items.find(
            (candidate) =>
              candidate.name
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .toLocaleLowerCase("es-CL") === normalizedName,
          ) ??
          null;
        return { ...line, item };
      }),
    [items, pedidoPublico],
  );
  const unidadesPedidoPublico = pedidoPublico.reduce((total, line) => total + line.qty, 0);
  const totalPedidoPublico = lineasPedidoPublico.reduce(
    (total, line) => total + (line.item?.price ?? line.unitPrice ?? 0) * line.qty,
    0,
  );

  const agregarAlPedidoPublico = (item: MenuItem) => {
    if (!sucursal) return;
    const current = pedidoPublicoListo ? pedidoPublico : readPublicOrderCart(sucursal);
    const next = addPublicOrderLine(current, {
      productId: item.id,
      name: item.name,
      unitPrice: item.price,
      available: item.available,
    });
    setPedidoPublico(next);
    setPedidoPublicoListo(true);
    writePublicOrderCart(sucursal, next);
  };

  const quitarDelPedidoPublico = (line: Pick<PublicOrderCartLine, "productId" | "name">) => {
    if (!sucursal) return;
    const next = removePublicOrderLine(pedidoPublico, line);
    setPedidoPublico(next);
    writePublicOrderCart(sucursal, next);
  };

  const fondo = pageBackgroundStyle(theme);
  const velo = pageOverlayStyle(theme);

  // Mientras no termina la consulta de tema no mostramos nombres, logos,
  // saludos ni placeholders de negocio. El cliente ve únicamente el fondo,
  // evitando el parpadeo de "Nuestra carta" o mensajes de otra sucursal.
  if (theme === LOADING_CARTA_THEME) {
    return (
      <div
        aria-busy="true"
        aria-label={isBdm ? "Cargando carta de BDM Lounge" : "Cargando"}
        className={`min-h-screen bg-canvas ${isBdm ? "carta-bdm carta-bdm-loading" : ""}`}
        style={fondo ?? undefined}
      >
        {isBdm && (
          <div className="mx-auto max-w-3xl px-5 py-10 sm:px-8">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-ink/60">
              BDM Lounge
            </p>
            <h1 className="mt-3 font-display text-4xl">Menú</h1>
            <div className="mt-8 space-y-4" aria-hidden="true">
              {[0, 1, 2].map((row) => (
                <div key={row} className="carta-bdm-loading-row" />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const retiroPanel =
    state === "listo" ? (
      <section
        style={brand?.soft}
        className={`mb-6 border-2 border-ink bg-card p-4 ${cornerCard[theme.corner]}`}
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-base font-bold">¿Lo quieres para llevar?</h2>
            <p className="mt-0.5 text-xs text-ink/60">
              Déjanos tus datos y el detalle del pedido. El local te confirma el horario por
              WhatsApp.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setRetiroAbierto((open) => !open);
              setRetiroEnviado(false);
            }}
            className="rounded-xl border-2 border-ink bg-butter px-4 py-2.5 text-sm font-bold"
          >
            {retiroAbierto ? "Cerrar" : "Pedir para llevar"}
          </button>
        </div>
        {retiroAbierto && (
          <form
            className="mt-4 grid gap-2 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const destino = socialHref("whatsapp", theme.whatsapp);
              if (!destino) return;
              const mensaje = [
                "Hola, quiero pedir para llevar.",
                `Nombre: ${String(form.get("nombre") ?? "")}`,
                `Teléfono: ${String(form.get("telefono") ?? "")}`,
                `Pedido: ${String(form.get("pedido") ?? "")}`,
              ].join("\n");
              window.open(
                `${destino}?text=${encodeURIComponent(mensaje)}`,
                "_blank",
                "noopener,noreferrer",
              );
              setRetiroEnviado(true);
            }}
          >
            <input
              required
              name="nombre"
              placeholder="Tu nombre"
              aria-label="Tu nombre"
              className="rounded-lg border-2 border-ink bg-canvas px-3 py-2 text-sm"
            />
            <input
              required
              name="telefono"
              placeholder="Tu teléfono"
              aria-label="Tu teléfono"
              className="rounded-lg border-2 border-ink bg-canvas px-3 py-2 text-sm"
            />
            <textarea
              required
              name="pedido"
              placeholder="Escribe tu pedido (producto y cantidad)"
              aria-label="Detalle del pedido"
              rows={3}
              className="sm:col-span-2 rounded-lg border-2 border-ink bg-canvas px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={!socialHref("whatsapp", theme.whatsapp)}
              className="rounded-xl border-2 border-ink bg-lime px-4 py-2.5 text-sm font-bold text-lime-foreground disabled:opacity-40"
            >
              Enviar por WhatsApp
            </button>
            {retiroEnviado && (
              <p role="status" className="self-center text-xs font-semibold text-ink/65">
                Se abrió WhatsApp con tu solicitud. Espera la confirmación del local.
              </p>
            )}
            {!socialHref("whatsapp", theme.whatsapp) && (
              <p className="self-center text-xs font-semibold text-coral">
                Este local todavía no configuró su WhatsApp.
              </p>
            )}
          </form>
        )}
      </section>
    ) : null;

  const autoservicioPanel =
    theme.selfservice_enabled && state === "listo" ? (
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
          onClick={() => auto.activar()}
          className="rounded-xl border-2 border-ink bg-lime px-5 py-2.5 text-sm font-bold text-lime-foreground transition hover:-translate-y-px"
        >
          <ShoppingCart aria-hidden className="mr-2 inline size-4" />
          Pedido autoservicio
        </button>
      </section>
    ) : null;

  return (
    <div
      style={fondo ?? undefined}
      className={`carta-apple min-h-screen text-ink transition-opacity duration-300 ${sucursal === "bdm-lounge" ? "carta-bdm" : ""} ${fondo ? "" : "bg-canvas"}`}
    >
      {velo && <div aria-hidden className="pointer-events-none fixed inset-0 -z-10" style={velo} />}
      {theme.cover_url && !isBdm && (
        <img
          src={theme.cover_url}
          alt={theme.title || "Portada del local"}
          decoding="async"
          fetchPriority="high"
          className="h-36 w-full border-b-2 border-ink object-cover sm:h-52"
        />
      )}
      {isBdm ? (
        <header className="carta-bdm-menu-header">
          <div className="carta-bdm-header-inner">
            <Link
              to="/restaurante/$sucursal"
              params={{ sucursal: "bdm-lounge" }}
              className="carta-bdm-home-link"
              aria-label="BDM Lounge, ir a la Landing"
            >
              <span className="carta-bdm-wordmark" aria-hidden="true">
                <span>BDM</span>
                <small>Lounge</small>
              </span>
              {logoUrl && (
                <img
                  src={logoUrl}
                  alt=""
                  decoding="async"
                  onError={() => setLogoError(true)}
                  className="carta-bdm-logo"
                />
              )}
              <span className="carta-bdm-header-tagline">Bar · Dining · Moments</span>
            </Link>
            <a href="#bdm-mi-cuenta" className="carta-bdm-account-link">
              <UserRound aria-hidden className="size-4" />
              <span>Mi cuenta</span>
              <ChevronDown aria-hidden className="size-3.5" />
            </a>
          </div>
          <div className="carta-bdm-hero">
            <div className="carta-bdm-hero-media" aria-hidden="true">
              <img
                src="/assets/bdm-lounge/bdm-lounge-menu-hero.webp"
                alt=""
                fetchPriority="high"
                decoding="async"
              />
            </div>
            <div className="carta-bdm-hero-copy">
              <h1 className="carta-bdm-title">BDM Lounge</h1>
              <p>{theme.tagline || "Descubre nuestra carta."}</p>
              <Link
                to="/restaurante/$sucursal"
                params={{ sucursal: "bdm-lounge" }}
                className="carta-bdm-hero-cta"
              >
                <Utensils aria-hidden className="size-4" />
                <span>Ir a la web</span>
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            </div>
          </div>
        </header>
      ) : (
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
      )}

      {/* Saludo flotante: un guiño cálido que no tapa la carta y se puede cerrar. */}
      {saludo &&
        saludoVisible &&
        !(isBdm && unidadesPedidoPublico > 0) &&
        !pedidoFormularioAbierto && (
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
        <nav
          id={isBdm ? "carta-categorias" : undefined}
          className={`sticky top-0 z-20 border-b-2 border-ink bg-card/95 backdrop-blur ${isBdm ? "carta-bdm-nav" : ""}`}
        >
          <div className="mx-auto max-w-5xl px-4 py-2.5 sm:px-6">
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink/40" />
              <input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder={isBdm ? "Buscar en la carta…" : "Buscar un plato o bebida…"}
                aria-label="Buscar en la carta"
                className={`w-full rounded-full border-2 border-ink bg-canvas py-2 pl-8 pr-8 text-sm ${isBdm ? "carta-bdm-search" : ""}`}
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
            {!q && !isBdm && (
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => setSeccion("__todo")}
                  aria-pressed={!porSecciones}
                  className={`carta-bdm-control rounded-full border-2 border-ink px-3 py-1.5 text-xs font-semibold transition-colors ${
                    isBdm
                      ? !porSecciones
                        ? "carta-bdm-control-active"
                        : ""
                      : porSecciones
                        ? "bg-canvas hover:bg-butter/50"
                        : "bg-ink text-card"
                  }`}
                >
                  Ver todo
                  <span className={`ml-1.5 ${porSecciones ? "text-ink/45" : "opacity-70"}`}>
                    {totalItems}
                  </span>
                </button>
                {grupos.length > 1 && (
                  <button
                    onClick={() => setSeccion(grupos[0]?.id ?? "")}
                    aria-pressed={porSecciones}
                    className={`carta-bdm-control rounded-full border-2 border-ink px-3 py-1.5 text-xs font-semibold transition-colors ${
                      isBdm
                        ? porSecciones
                          ? "carta-bdm-control-active"
                          : ""
                        : porSecciones
                          ? "bg-ink text-card"
                          : "bg-canvas hover:bg-butter/50"
                    }`}
                  >
                    Ver por secciones
                  </button>
                )}
                <div className="ml-auto flex gap-1.5">
                  {vistas.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => cambiarVista(v.id)}
                      aria-pressed={vista === v.id}
                      aria-label={v.label}
                      title={v.label}
                      className={`carta-bdm-control inline-flex items-center gap-1 rounded-full border-2 border-ink px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                        isBdm
                          ? vista === v.id
                            ? "carta-bdm-control-active"
                            : ""
                          : vista === v.id
                            ? "bg-ink text-card"
                            : "bg-canvas hover:bg-butter/50"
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
                {isBdm && (
                  <button
                    type="button"
                    onClick={() => {
                      setSeccion("__todo");
                      setActiveCategory("");
                      window.scrollTo({
                        top: 0,
                        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
                          ? "auto"
                          : "smooth",
                      });
                    }}
                    aria-pressed={!porSecciones && !activeCategory}
                    className={`carta-bdm-tab shrink-0 rounded-full border-2 border-ink px-3 py-1.5 text-xs font-semibold transition-colors ${
                      !porSecciones && !activeCategory ? "carta-bdm-tab-active" : ""
                    }`}
                  >
                    Todas
                  </button>
                )}
                {grupos.map((g) => {
                  const activo = isBdm
                    ? g.id === selectedCategory
                    : porSecciones && g.id === seccionActiva;
                  return (
                    <button
                      key={g.id || "otros"}
                      onClick={() => (isBdm ? seleccionarCategoria(g.id) : setSeccion(g.id))}
                      aria-pressed={activo}
                      className={`carta-bdm-tab shrink-0 rounded-full border-2 border-ink px-3 py-1.5 text-xs font-semibold transition-colors ${
                        isBdm
                          ? activo
                            ? "carta-bdm-tab-active"
                            : ""
                          : activo
                            ? "bg-ink text-card"
                            : "bg-canvas hover:bg-butter/50"
                      }`}
                    >
                      {g.name}
                      {!isBdm && (
                        <span className={`ml-1.5 ${activo ? "opacity-70" : "text-ink/45"}`}>
                          {items.filter((i) => (i.categoryId || "") === g.id).length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </nav>
      )}

      <main
        className={`mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10 ${isBdm ? "carta-bdm-main" : ""}`}
      >
        {!isBdm && sucursal && (
          <ClienteClubRegistro slug={sucursal} showCardLookup requireEmail={false} />
        )}
        {!isBdm && retiroPanel}
        {!isBdm && autoservicioPanel}
        {isBdm && state === "cargando" && (
          <div role="status" aria-live="polite" className="carta-bdm-loading-list">
            <span className="sr-only">Cargando productos y categorías</span>
            {[0, 1, 2].map((row) => (
              <div key={row} className="carta-bdm-loading-row" aria-hidden="true" />
            ))}
          </div>
        )}
        {state === "error" && (
          <div
            className={`rounded-xl border-2 border-ink bg-coral/25 px-4 py-3 text-sm font-semibold ${isBdm ? "carta-bdm-message" : ""}`}
          >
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
          <p
            className={`rounded-xl border-2 border-dashed border-ink/40 p-8 text-center text-sm text-ink/55 ${isBdm ? "carta-bdm-message" : ""}`}
          >
            La carta aún no tiene productos publicados.
          </p>
        )}

        {sinResultados && (
          <p
            className={`rounded-xl border-2 border-dashed border-ink/40 p-8 text-center text-sm text-ink/55 ${isBdm ? "carta-bdm-message" : ""}`}
          >
            No encontramos «{busqueda}» en la carta.
          </p>
        )}

        {visibles.map((g) => (
          <section
            key={g.id || "otros"}
            id={cartaSectionId(g.id)}
            data-carta-category={g.id}
            className={`mb-10 scroll-mt-28 ${isBdm ? "carta-bdm-category" : ""}`}
          >
            <div className={isBdm ? "carta-bdm-section-heading" : ""}>
              <h2
                className={`mb-4 border-b-2 border-ink pb-2 font-display text-lg font-semibold uppercase tracking-[0.14em] ${isBdm ? "carta-bdm-section-title" : ""}`}
              >
                {g.name}
              </h2>
              {isBdm && porSecciones && (
                <button
                  type="button"
                  onClick={() => setSeccion("__todo")}
                  className="carta-bdm-see-all"
                >
                  Ver todas <ArrowRight aria-hidden className="size-4" />
                </button>
              )}
            </div>
            <div className={gridClass}>
              {itemsDe(g.id).map((item, idx) => (
                <article
                  key={item.id}
                  style={{ animationDelay: `${Math.min(idx, 8) * 60}ms` }}
                  className={`pop group border-2 border-ink bg-card ${isBdm ? "carta-bdm-product" : ""} ${isBdm && vista === "foto" ? "carta-bdm-product-photo" : ""} ${
                    vista === "foto"
                      ? "flex flex-col gap-3 p-3"
                      : vista === "compacta"
                        ? "flex gap-3 px-3 py-2"
                        : "flex gap-3 p-3"
                  } ${cornerCard[theme.corner]} ${animationClass[theme.animation]} ${
                    item.available ? "" : "opacity-60"
                  }`}
                >
                  {theme.show_images && item.imageUrl ? (
                    <div
                      className={`carta-bdm-product-frame shrink-0 overflow-hidden rounded-xl border-2 border-ink ${
                        vista === "foto"
                          ? "aspect-[4/3] w-full"
                          : isBdm
                            ? "aspect-[4/3] w-[34%] min-w-[88px] max-w-40"
                            : "size-16"
                      }`}
                    >
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        className={`size-full object-cover transition-transform duration-300 ease-out will-change-transform group-hover:scale-125 group-focus-within:scale-125 group-active:scale-125 ${isBdm ? "carta-bdm-product-image" : ""}`}
                      />
                    </div>
                  ) : theme.show_images && vista !== "compacta" ? (
                    <div
                      className={`carta-bdm-product-frame grid shrink-0 place-items-center rounded-xl border-2 border-dashed border-ink/40 bg-butter/30 text-[9px] uppercase tracking-[0.14em] text-ink/40 ${
                        vista === "foto"
                          ? "aspect-[4/3] w-full"
                          : isBdm
                            ? "aspect-[4/3] w-[34%] min-w-[88px] max-w-40"
                            : "size-16"
                      }`}
                    >
                      Sin foto
                    </div>
                  ) : null}

                  <div
                    className={`min-w-0 flex-1 ${isBdm && vista === "foto" ? "carta-bdm-product-content" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3
                        className={`min-w-0 flex-1 break-words font-display text-sm font-semibold ${isBdm ? "carta-bdm-product-name" : ""}`}
                      >
                        {item.name}
                      </h3>
                      {theme.show_prices && (
                        <span
                          className={`max-w-[42%] shrink-0 text-right font-display text-base font-bold ${isBdm ? "carta-bdm-price" : ""}`}
                        >
                          {formatCLP(item.price)}
                        </span>
                      )}
                    </div>
                    {theme.show_descriptions && item.description && (
                      <p
                        className={`mt-1 line-clamp-2 text-pretty text-xs text-ink/60 ${isBdm ? "carta-bdm-description" : ""}`}
                      >
                        {item.description}
                      </p>
                    )}
                    {item.details && (
                      <details className="mt-2 text-xs">
                        <summary className="cursor-pointer font-semibold text-ink/70">
                          {isBdm ? "Ver detalles" : "Ver detalle del plato"}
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

                    <div
                      className={`mt-2 flex flex-wrap items-center gap-1.5 ${isBdm ? "carta-bdm-product-actions" : ""}`}
                    >
                      {puedePedir &&
                        item.available &&
                        (isBdm ? (
                          <button
                            type="button"
                            onClick={() => auto.agregar(item)}
                            aria-label={`Agregar ${item.name} a tu pedido en mesa`}
                            title="Pedir en mi mesa"
                            className="carta-bdm-add-button"
                          >
                            <Plus aria-hidden className="size-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => auto.agregar(item)}
                            className="rounded-full border-2 border-ink bg-lime px-2.5 py-0.5 text-[11px] font-bold text-lime-foreground transition hover:-translate-y-px"
                          >
                            + Agregar
                          </button>
                        ))}
                      {isBdm && item.available && (
                        <button
                          type="button"
                          onClick={() => agregarAlPedidoPublico(item)}
                          className="carta-bdm-order-add-button"
                          aria-label={`Agregar ${item.name} al carrito para pedir a BDM Lounge`}
                        >
                          <ShoppingCart aria-hidden className="size-3.5" /> Añadir al carrito
                        </button>
                      )}
                      {(!isBdm || !item.available) && (
                        <span
                          className={`inline-block rounded-full border-2 border-ink px-2 py-0.5 text-[10px] font-bold ${
                            item.available
                              ? "bg-lime text-lime-foreground"
                              : "bg-coral text-coral-foreground"
                          }`}
                        >
                          {item.available ? "Disponible" : "Agotado"}
                        </span>
                      )}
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

        {isBdm && sucursal && (
          <section id="bdm-mi-cuenta" className="carta-bdm-secondary-section">
            <h2>Club BDM</h2>
            <ClienteClubRegistro slug={sucursal} showCardLookup requireEmail />
          </section>
        )}
        {isBdm && retiroPanel}
        {isBdm && autoservicioPanel}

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
      {isBdm &&
        pedidoPublicoListo &&
        state === "listo" &&
        unidadesPedidoPublico > 0 &&
        !pedidoFormularioAbierto && (
          <div className="bdm-public-order-dock" aria-live="polite">
            <span>
              <ShoppingCart aria-hidden className="size-4" />
              {unidadesPedidoPublico} · {formatCLP(totalPedidoPublico)}
            </span>
            <button
              type="button"
              onClick={() => setPedidoFormularioAbierto(true)}
              aria-label={`Pagar pedido de ${unidadesPedidoPublico} ${unidadesPedidoPublico === 1 ? "producto" : "productos"}`}
              className="bdm-public-order-checkout"
            >
              Pagar <ArrowRight aria-hidden className="size-4" />
            </button>
          </div>
        )}
      {isBdm && sucursal && (
        <BdmPublicOrderModal
          open={pedidoFormularioAbierto}
          branch={sucursal}
          menuHref={`/carta/${sucursal}`}
          whatsapp={theme.whatsapp}
          lines={lineasPedidoPublico.map((line) => ({
            ...(line.productId ? { productId: line.productId } : {}),
            name: line.item?.name ?? line.name,
            qty: line.qty,
            unitPrice: line.item?.price ?? null,
            available: Boolean(line.item?.available),
          }))}
          onClose={() => setPedidoFormularioAbierto(false)}
          onDecrease={quitarDelPedidoPublico}
          onIncrease={(line) => {
            const item =
              (line.productId
                ? items.find((candidate) => candidate.id === line.productId)
                : undefined) ??
              items.find(
                (candidate) =>
                  candidate.name.localeCompare(line.name, "es-CL", { sensitivity: "base" }) === 0,
              );
            if (item) agregarAlPedidoPublico(item);
          }}
        />
      )}
      {mostrarIrArriba && (
        <button
          type="button"
          onClick={() =>
            window.scrollTo({
              top: 0,
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
                ? "auto"
                : "smooth",
            })
          }
          className={`fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-4 z-50 inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-4 text-xs font-bold shadow-md transition hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 sm:bottom-6 sm:left-6 ${
            isBdm
              ? "border-[#c9a96d] bg-[#171510] text-[#f4eee2] hover:bg-[#c9a96d] hover:text-[#0d0c0a]"
              : "border-ink bg-card text-ink hover:bg-butter"
          }`}
        >
          <ArrowUp aria-hidden className="size-4" />
          Ir arriba
        </button>
      )}
    </div>
  );
}
