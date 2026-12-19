/* ============================================================
 * Marca del servicio: colores y tipografías de TODA la app.
 *
 * Lo elige el equipo dueño del software desde su panel y queda guardado en
 * la fila única de `saas_estilo`. Lo leen todas las pantallas: el POS, la
 * portada de la carta (`/carta`) y las cartas públicas de cada local.
 *
 * Además:
 *  · cada zona (panel, portada, carta) puede tener su propia tipografía;
 *  · cada restaurante puede tener la suya, que manda en su carta;
 *  · hay logo propio del servicio.
 *
 * Siempre hay copia en el navegador (localStorage) para pintar al instante,
 * incluso sin internet.
 * ========================================================== */

import { normalizeLogoUrl } from "@/lib/logo-url";

export const MARCA_CACHE_KEY = "orderly-marca";
/** Declaraciones CSS ya calculadas: las pinta el script de arranque. */
export const MARCA_CSS_KEY = "orderly-marca-css";
/** Hoja de Google Fonts que toca cargar: también la pide el arranque. */
export const MARCA_FUENTES_KEY = "orderly-marca-fuentes";
export const MARCA_EVENT = "orderly-marca-change";

/** Tipografías disponibles (todas de Google Fonts). */
export const FUENTES = [
  { id: "space-grotesk", nombre: "Space Grotesk", css: '"Space Grotesk"', peso: "500;600;700" },
  { id: "outfit", nombre: "Outfit", css: '"Outfit"', peso: "400;500;600;700" },
  { id: "inter", nombre: "Inter", css: '"Inter"', peso: "400;500;600;700" },
  { id: "dm-sans", nombre: "DM Sans", css: '"DM Sans"', peso: "400;500;700" },
  { id: "manrope", nombre: "Manrope", css: '"Manrope"', peso: "400;500;600;700" },
  { id: "poppins", nombre: "Poppins", css: '"Poppins"', peso: "400;500;600;700" },
  { id: "montserrat", nombre: "Montserrat", css: '"Montserrat"', peso: "400;500;600;700" },
  { id: "nunito", nombre: "Nunito", css: '"Nunito"', peso: "400;600;700" },
  { id: "playfair", nombre: "Playfair Display", css: '"Playfair Display"', peso: "500;600;700" },
  { id: "lora", nombre: "Lora", css: '"Lora"', peso: "400;500;600;700" },
  { id: "bebas", nombre: "Bebas Neue", css: '"Bebas Neue"', peso: "400" },
  { id: "oswald", nombre: "Oswald", css: '"Oswald"', peso: "400;500;600;700" },
] as const;

export type FuenteId = (typeof FUENTES)[number]["id"];
/** Vacío = usa la tipografía general. */
export type FuenteOpcional = FuenteId | "";

/** Zonas del sistema que pueden tener tipografía propia. */
export type Seccion = "panel" | "portada" | "carta";

export const SECCIONES: { id: Seccion; nombre: string; ayuda: string }[] = [
  { id: "panel", nombre: "Pantallas del equipo", ayuda: "Mesas, cocina, caja, panel y admin" },
  { id: "portada", nombre: "Portada de la carta", ayuda: "Donde el cliente elige restaurante" },
  { id: "carta", nombre: "Carta del restaurante", ayuda: "La carta pública de cada local" },
];

export interface ParFuentes {
  titulos: FuenteOpcional;
  texto: FuenteOpcional;
}

export interface Marca {
  /** Color de acento principal (encabezados, etiquetas destacadas). */
  acento: string;
  /** Color de las acciones principales (guardar, cobrar, confirmar). */
  accion: string;
  /** Color de avisos y errores. */
  alerta: string;
  /** Fondo general de la app y de la carta. */
  fondo: string;
  /** Color del texto y de los bordes. */
  tinta: string;
  /** Tipografía de los títulos. */
  fuenteTitulos: FuenteId;
  /** Tipografía del texto corrido. */
  fuenteTexto: FuenteId;
  /** Tipografías por zona (vacío = usa las generales). */
  secciones: Record<Seccion, ParFuentes>;
  /** Logo del servicio (dirección de la imagen). Vacío = iniciales «BJ». */
  logoUrl: string;
}

const SIN_FUENTES: ParFuentes = { titulos: "", texto: "" };

export const MARCA_DEFECTO: Marca = {
  acento: "#f6c453",
  accion: "#4cae62",
  alerta: "#e2603c",
  fondo: "#f5f2e9",
  tinta: "#242220",
  fuenteTitulos: "space-grotesk",
  fuenteTexto: "outfit",
  secciones: { panel: SIN_FUENTES, portada: SIN_FUENTES, carta: SIN_FUENTES },
  logoUrl: "",
};

/** Combinaciones listas para usar (sólo colores y tipografías generales). */
export const PRESETS: { nombre: string; marca: Partial<Marca> }[] = [
  { nombre: "Original", marca: MARCA_DEFECTO },
  {
    nombre: "Cacao",
    marca: {
      acento: "#d99a4e",
      accion: "#7a9e5b",
      alerta: "#c0492f",
      fondo: "#f4ece2",
      tinta: "#2b1d14",
      fuenteTitulos: "playfair",
      fuenteTexto: "lora",
    },
  },
  {
    nombre: "Menta",
    marca: {
      acento: "#8fd6c1",
      accion: "#2fa98a",
      alerta: "#e2603c",
      fondo: "#f2f8f5",
      tinta: "#1d2b27",
      fuenteTitulos: "dm-sans",
      fuenteTexto: "dm-sans",
    },
  },
  {
    nombre: "Noche",
    marca: {
      acento: "#f0b429",
      accion: "#3d8bfd",
      alerta: "#ef5350",
      fondo: "#1b1b1f",
      tinta: "#f2f1ee",
      fuenteTitulos: "bebas",
      fuenteTexto: "inter",
    },
  },
  {
    nombre: "Cereza",
    marca: {
      acento: "#f4a3b4",
      accion: "#d6455d",
      alerta: "#b3202f",
      fondo: "#fdf3f4",
      tinta: "#2a161a",
      fuenteTitulos: "poppins",
      fuenteTexto: "nunito",
    },
  },
];

export function esHex(v: unknown): v is string {
  return typeof v === "string" && /^#([0-9a-fA-F]{6})$/.test(v);
}

function esFuente(v: unknown): v is FuenteId {
  return typeof v === "string" && FUENTES.some((f) => f.id === v);
}

export function fuenteOpcional(v: unknown): FuenteOpcional {
  return esFuente(v) ? v : "";
}

export function fuente(id: FuenteId): (typeof FUENTES)[number] {
  return FUENTES.find((f) => f.id === id) ?? FUENTES[0];
}

/** Texto legible (claro u oscuro) sobre un color de fondo. */
export function contraste(hex: string): string {
  const h = esHex(hex) ? hex.slice(1) : "ffffff";
  const canal = (i: number) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const l = 0.2126 * canal(0) + 0.7152 * canal(2) + 0.0722 * canal(4);
  return l > 0.5 ? "#1a1a1a" : "#ffffff";
}

/** Mezcla un color con blanco o negro (0 = original, 1 = destino). */
function mezclar(hex: string, hacia: "claro" | "oscuro", cantidad: number): string {
  const h = esHex(hex) ? hex.slice(1) : "000000";
  const objetivo = hacia === "claro" ? 255 : 0;
  const parte = (i: number) => {
    const c = parseInt(h.slice(i, i + 2), 16);
    const v = Math.round(c + (objetivo - c) * cantidad);
    return v.toString(16).padStart(2, "0");
  };
  return `#${parte(0)}${parte(2)}${parte(4)}`;
}

function parDeFuentes(v: unknown): ParFuentes {
  const o = (v ?? {}) as Record<string, unknown>;
  return { titulos: fuenteOpcional(o["titulos"]), texto: fuenteOpcional(o["texto"]) };
}

export function normalizar(parcial: Partial<Marca> | null | undefined): Marca {
  const m = parcial ?? {};
  const s = (m.secciones ?? {}) as Partial<Record<Seccion, ParFuentes>>;
  return {
    acento: esHex(m.acento) ? m.acento : MARCA_DEFECTO.acento,
    accion: esHex(m.accion) ? m.accion : MARCA_DEFECTO.accion,
    alerta: esHex(m.alerta) ? m.alerta : MARCA_DEFECTO.alerta,
    fondo: esHex(m.fondo) ? m.fondo : MARCA_DEFECTO.fondo,
    tinta: esHex(m.tinta) ? m.tinta : MARCA_DEFECTO.tinta,
    fuenteTitulos: esFuente(m.fuenteTitulos) ? m.fuenteTitulos : MARCA_DEFECTO.fuenteTitulos,
    fuenteTexto: esFuente(m.fuenteTexto) ? m.fuenteTexto : MARCA_DEFECTO.fuenteTexto,
    secciones: {
      panel: parDeFuentes(s.panel),
      portada: parDeFuentes(s.portada),
      carta: parDeFuentes(s.carta),
    },
    logoUrl: typeof m.logoUrl === "string" ? m.logoUrl.trim() : "",
  };
}

/** Qué tipografías usa una zona: la propia si tiene, si no la general. */
export function fuentesDeSeccion(
  m: Marca,
  seccion: Seccion,
  extra?: ParFuentes | null,
): { titulos: FuenteId; texto: FuenteId } {
  const propia = m.secciones[seccion] ?? SIN_FUENTES;
  const preferida = extra ?? SIN_FUENTES;
  return {
    titulos: (preferida.titulos || propia.titulos || m.fuenteTitulos) as FuenteId,
    texto: (preferida.texto || propia.texto || m.fuenteTexto) as FuenteId,
  };
}

/* ── Pintar la marca en la pantalla ─────────────────────────────────────── */

const LINK_ID = "marca-fuentes";

export function hojaDeFuentes(titulos: FuenteId, texto: FuenteId): string {
  const familias = Array.from(new Set([titulos, texto])).map((id) => {
    const f = fuente(id);
    return `family=${f.nombre.replace(/ /g, "+")}:wght@${f.peso}`;
  });
  return `https://fonts.googleapis.com/css2?${familias.join("&")}&display=swap`;
}

function cargarHoja(href: string) {
  if (typeof document === "undefined") return;
  let link = document.getElementById(LINK_ID) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement("link");
    link.id = LINK_ID;
    link.rel = "stylesheet";
    document.head.appendChild(link);
  }
  if (link.href !== href) link.href = href;
}

export function cargarFuentes(m: Marca, seccion: Seccion = "panel") {
  const f = fuentesDeSeccion(m, seccion);
  cargarHoja(hojaDeFuentes(f.titulos, f.texto));
}

function modoOscuroActivo(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.classList.contains("dark");
}

/**
 * Calcula todas las variables de color y tipografía.
 *
 * En modo oscuro se conservan los colores elegidos (acento, acciones, avisos)
 * pero el fondo se oscurece y el texto se aclara, para que el interruptor
 * claro/oscuro siga funcionando con cualquier marca.
 */
export function variables(
  m: Marca,
  opciones: { seccion?: Seccion; oscuro?: boolean; fuentes?: ParFuentes | null },
): Record<string, string> {
  const pedidoOscuro = opciones.oscuro ?? modoOscuroActivo();
  const marcaEsOscura = contraste(m.fondo) === "#ffffff";

  // Fondo y tinta según el modo pedido.
  const fondo = pedidoOscuro
    ? marcaEsOscura
      ? m.fondo
      : mezclar(m.tinta, "oscuro", 0.25)
    : marcaEsOscura
      ? mezclar(m.tinta, "claro", 0.94)
      : m.fondo;
  const tinta = pedidoOscuro
    ? marcaEsOscura
      ? m.tinta
      : mezclar(m.fondo, "claro", 0.75)
    : marcaEsOscura
      ? mezclar(m.tinta, "oscuro", 0.85)
      : m.tinta;
  const oscuro = contraste(fondo) === "#ffffff";
  const superficie = mezclar(fondo, oscuro ? "claro" : "claro", oscuro ? 0.08 : 0.45);

  const v: Record<string, string> = {
    "--canvas": fondo,
    "--background": fondo,
    "--card": superficie,
    "--popover": superficie,
    "--ink": tinta,
    "--foreground": tinta,
    "--card-foreground": tinta,
    "--popover-foreground": tinta,
    "--primary": tinta,
    "--primary-foreground": fondo,
    "--secondary": mezclar(fondo, oscuro ? "claro" : "oscuro", 0.08),
    "--secondary-foreground": tinta,
    "--muted": mezclar(fondo, oscuro ? "claro" : "oscuro", 0.08),
    "--muted-foreground": mezclar(tinta, oscuro ? "oscuro" : "claro", 0.35),
    "--accent": mezclar(m.acento, oscuro ? "oscuro" : "claro", oscuro ? 0.45 : 0.55),
    "--accent-foreground": tinta,
    "--butter": m.acento,
    "--butter-foreground": contraste(m.acento),
    "--lime": m.accion,
    "--lime-foreground": contraste(m.accion),
    "--coral": m.alerta,
    "--coral-foreground": contraste(m.alerta),
    "--destructive": m.alerta,
    "--destructive-foreground": contraste(m.alerta),
    "--border": tinta,
    "--input": tinta,
    "--ring": tinta,
  };
  const sky = mezclar(m.acento, oscuro ? "oscuro" : "claro", 0.25);
  const lila = mezclar(m.accion, oscuro ? "oscuro" : "claro", 0.3);
  v["--sky"] = sky;
  v["--sky-foreground"] = contraste(sky);
  v["--lila"] = lila;
  v["--lila-foreground"] = contraste(lila);

  const f = fuentesDeSeccion(m, opciones.seccion ?? "panel", opciones.fuentes);
  const titulos = fuente(f.titulos).css;
  const texto = fuente(f.texto).css;
  v["--font-display"] = `${titulos}, ui-sans-serif, system-ui, sans-serif`;
  v["--font-body"] = `${texto}, ui-sans-serif, system-ui, sans-serif`;
  v["--font-sans"] = `${texto}, ui-sans-serif, system-ui, sans-serif`;
  return v;
}

/** Aplica colores y tipografías al documento entero. */
export function aplicarMarca(
  parcial: Partial<Marca> | null | undefined,
  opciones: { seccion?: Seccion; oscuro?: boolean; fuentes?: ParFuentes | null } = {},
) {
  if (typeof document === "undefined") return;
  const m = normalizar(parcial);
  const v = variables(m, opciones);
  const raiz = document.documentElement.style;
  for (const [clave, valor] of Object.entries(v)) raiz.setProperty(clave, valor);

  const f = fuentesDeSeccion(m, opciones.seccion ?? "panel", opciones.fuentes);
  const href = hojaDeFuentes(f.titulos, f.texto);
  cargarHoja(href);

  // Copia lista para el próximo arranque: así la pantalla abre ya pintada.
  try {
    const css = Object.entries(v)
      .map(([k, val]) => `${k}:${val}`)
      .join(";");
    window.localStorage.setItem(MARCA_CSS_KEY, css);
    window.localStorage.setItem(MARCA_FUENTES_KEY, href);
  } catch {
    /* almacenamiento bloqueado */
  }
}

/* ── Copia en el navegador ──────────────────────────────────────────────── */

export function marcaGuardada(): Marca | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(MARCA_CACHE_KEY);
    return raw ? normalizar(JSON.parse(raw) as Partial<Marca>) : null;
  } catch {
    return null;
  }
}

export function guardarCopia(m: Marca) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MARCA_CACHE_KEY, JSON.stringify(m));
  } catch {
    /* almacenamiento bloqueado */
  }
}

/* ── Base de datos ──────────────────────────────────────────────────────── */

export function desdeFila(r: Record<string, unknown>): Marca {
  return normalizar({
    acento: r["marca_acento"] as string,
    accion: r["marca_accion"] as string,
    alerta: r["marca_alerta"] as string,
    fondo: r["marca_fondo"] as string,
    tinta: r["marca_tinta"] as string,
    fuenteTitulos: r["fuente_titulos"] as FuenteId,
    fuenteTexto: r["fuente_texto"] as FuenteId,
    secciones: {
      panel: {
        titulos: fuenteOpcional(r["fuente_titulos_panel"]),
        texto: fuenteOpcional(r["fuente_texto_panel"]),
      },
      portada: {
        titulos: fuenteOpcional(r["fuente_titulos_portada"]),
        texto: fuenteOpcional(r["fuente_texto_portada"]),
      },
      carta: {
        titulos: fuenteOpcional(r["fuente_titulos_carta"]),
        texto: fuenteOpcional(r["fuente_texto_carta"]),
      },
    },
    logoUrl: normalizeLogoUrl(typeof r["logo_url"] === "string" ? (r["logo_url"] as string) : ""),
  });
}

/** Lee la marca elegida por el equipo dueño. Nunca lanza. */
export async function fetchMarca(): Promise<Marca | null> {
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    // No usamos `select("*")`: una columna nueva ausente en una instalación
    // antigua hace fallar toda la consulta y deja incluso el logo en blanco.
    const completa = [
      "id",
      "marca_acento,marca_accion,marca_alerta,marca_fondo,marca_tinta",
      "fuente_titulos,fuente_texto",
      "fuente_titulos_panel,fuente_texto_panel,fuente_titulos_portada,fuente_texto_portada",
      "fuente_titulos_carta,fuente_texto_carta,logo_url",
    ].join(",");
    const primera = await supabase.from("saas_estilo").select(completa).limit(1).maybeSingle();
    if (!primera.error && primera.data)
      return desdeFila(primera.data as unknown as Record<string, unknown>);

    // Compatibilidad con la migración de colores anterior al logo por sección.
    const anterior = await supabase
      .from("saas_estilo")
      .select(
        "id,marca_acento,marca_accion,marca_alerta,marca_fondo,marca_tinta,fuente_titulos,fuente_texto,logo_url",
      )
      .limit(1)
      .maybeSingle();
    if (!anterior.error && anterior.data)
      return desdeFila(anterior.data as Record<string, unknown>);

    // La instalación mínima todavía puede entregar la fila y conservar los
    // valores por defecto mientras se aplican las migraciones de branding.
    const minima = await supabase
      .from("saas_estilo")
      .select("id,app_skin,modo")
      .limit(1)
      .maybeSingle();
    return minima.error || !minima.data ? null : desdeFila(minima.data as Record<string, unknown>);
  } catch {
    return null;
  }
}

/**
 * Guarda la marca para todo el servicio. Devuelve `true` si la base la
 * aceptó; pueden hacerlo superadmin y administradores/dueños del tenant.
 */
export async function guardarMarca(
  m: Marca,
): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    const { error } = await supabase.from("saas_estilo").upsert(
      {
        id: true,
        marca_acento: m.acento,
        marca_accion: m.accion,
        marca_alerta: m.alerta,
        marca_fondo: m.fondo,
        marca_tinta: m.tinta,
        fuente_titulos: m.fuenteTitulos,
        fuente_texto: m.fuenteTexto,
        fuente_titulos_panel: m.secciones.panel.titulos || null,
        fuente_texto_panel: m.secciones.panel.texto || null,
        fuente_titulos_portada: m.secciones.portada.titulos || null,
        fuente_texto_portada: m.secciones.portada.texto || null,
        fuente_titulos_carta: m.secciones.carta.titulos || null,
        fuente_texto_carta: m.secciones.carta.texto || null,
        logo_url: normalizeLogoUrl(m.logoUrl) || null,
      },
      { onConflict: "id" },
    );
    if (error) {
      const message =
        error.code === "42501"
          ? "Tu cuenta no tiene permisos para cambiar la marca. Necesitas ser administrador o dueño del tenant, o superadmin de plataforma."
          : `No se pudo guardar la marca: ${error.message}`;
      return { ok: false, message };
    }
    guardarCopia(m);
    aplicarMarca(m);
    if (typeof window !== "undefined")
      window.dispatchEvent(new CustomEvent(MARCA_EVENT, { detail: m }));
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "No se pudo guardar la marca.",
    };
  }
}
