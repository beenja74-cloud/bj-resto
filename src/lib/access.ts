export type ViewKey =
  | "mesas"
  | "caja"
  | "caja_propia"
  | "cocina"
  | "inventario"
  | "inventario_ver"
  | "menu"
  | "carta"
  | "propinas"
  | "premios"
  | "cortes"
  | "dashboard"
  | "finanzas_sucursal"
  | "impresoras"
  | "logs";

export const VIEWS: { key: ViewKey; label: string; to: string }[] = [
  { key: "mesas", label: "Mapa de mesas", to: "/app/mesas" },
  { key: "caja", label: "Caja y pagos", to: "/caja" },
  { key: "caja_propia", label: "Cobrar mis mesas", to: "/caja" },
  { key: "cocina", label: "Cocina (KDS)", to: "/cocina" },
  { key: "inventario", label: "Inventario", to: "/inventario" },
  { key: "inventario_ver", label: "Inventario (solo ver)", to: "/inventario" },
  { key: "menu", label: "Administración de menú", to: "/menu" },
  { key: "carta", label: "Carta y QR", to: "/carta-qr" },
  { key: "propinas", label: "Mis propinas", to: "/garzon" },
  { key: "premios", label: "Premios y descuentos", to: "/premios" },
  { key: "cortes", label: "Cortes de caja", to: "/cortes" },
  { key: "dashboard", label: "Dashboard en vivo", to: "/dashboard" },
  { key: "finanzas_sucursal", label: "Finanzas de esta sucursal", to: "/finanzas" },
  { key: "impresoras", label: "Impresoras térmicas", to: "/impresoras" },
  { key: "logs", label: "Registros y dispositivos", to: "/logs" },
];

const VIEW_ALIASES: Record<string, ViewKey> = {
  finanzas: "finanzas_sucursal",
  finanzas_local: "finanzas_sucursal",
};

/** Convierte nombres históricos de vistas al contrato que usa la aplicación. */
export function normalizeViews(raw: unknown): ViewKey[] {
  if (!Array.isArray(raw)) return [];
  const known = new Set<ViewKey>(VIEWS.map((view) => view.key));
  return [
    ...new Set(
      raw.flatMap((value) => {
        if (typeof value !== "string") return [];
        const key = VIEW_ALIASES[value.trim().toLowerCase()] ?? value.trim();
        return known.has(key as ViewKey) ? [key as ViewKey] : [];
      }),
    ),
  ];
}

/**
 * Jerarquía de personas del sistema, de mayor a menor alcance:
 *
 *  - dueño del servicio  → no es un rol del local: entra por `/saas` y no
 *    aparece en esta lista (ver `src/lib/saas.ts`).
 *  - `admin`    → JEFE DE LOCAL. Manda dentro de su restaurante.
 *  - `encargado`→ turno/piso: cobra, anula, arquea caja y mueve insumos,
 *                 pero no toca precios, finanzas ni el equipo.
 *  - `garzon`   → sólo sus mesas.
 *  - `cocina`   → sólo la pantalla de cocina (e insumos de lectura).
 *  - cliente    → no tiene cuenta: usa la carta pública por QR.
 */
export type AppRole = "admin" | "encargado" | "garzon" | "cocina";

/** Rol de plataforma; no es un rol operativo dentro de un restaurante. */
export type PlatformRole = "superadmin" | "dueno" | "operador";

export const ROLE_LABEL: Record<AppRole, string> = {
  admin: "Jefe de local",
  encargado: "Encargado de turno",
  garzon: "Garzón",
  cocina: "Cocina",
};

/** Qué hace cada rol, en una línea (se muestra al asignar el rol). */
export const ROLE_HINT: Record<AppRole, string> = {
  admin: "Manda en el local: equipo, precios, finanzas y caja.",
  encargado: "Cobra, anula, arquea la caja y mueve insumos. No toca precios ni finanzas.",
  garzon: "Toma pedidos y cobra sólo las mesas que atiende.",
  cocina: "Ve la pantalla de cocina y consulta insumos.",
};

/** Orden de mando: un rol sólo puede administrar a los de nivel menor. */
export const ROLE_RANK: Record<AppRole, number> = {
  admin: 3,
  encargado: 2,
  garzon: 1,
  cocina: 1,
};

export const ROLES: AppRole[] = ["admin", "encargado", "garzon", "cocina"];

/** Normaliza lo que venga de la base (o de datos viejos) a un rol válido. */
export function normalizeRole(raw: string | null | undefined): AppRole {
  const v = (raw ?? "").toLowerCase().trim();
  if (v === "admin" || v === "jefe" || v === "dueno" || v === "dueño") return "admin";
  if (v === "encargado" || v === "supervisor" || v === "caja" || v === "cajero") return "encargado";
  if (v === "cocina" || v === "chef" || v === "kitchen") return "cocina";
  return "garzon";
}

/** Vistas por defecto sugeridas al crear un empleado con ese rol. */
export const DEFAULT_VIEWS: Record<AppRole, ViewKey[]> = {
  admin: [
    "mesas",
    "caja",
    "cocina",
    "inventario",
    "menu",
    "carta",
    "propinas",
    "premios",
    "cortes",
    "dashboard",
    "finanzas_sucursal",
    "impresoras",
    "logs",
  ],
  encargado: [
    "mesas",
    "caja",
    "cocina",
    "inventario",
    "carta",
    "propinas",
    "premios",
    "cortes",
    "dashboard",
  ],
  garzon: ["mesas", "caja_propia", "carta", "propinas", "premios"],
  // Cocina ve el inventario, pero sólo de lectura (no edita ni ajusta stock).
  cocina: ["cocina", "carta", "inventario_ver"],
};

/**
 * Planes de suscripción: qué vistas incluye cada uno. El equipo del servicio
 * los usa como atajo en `/saas`, y puede agregar o quitar vistas a mano
 * (por ejemplo vender sólo «arqueo de caja» sobre el plan básico).
 */
export const PLANES: { id: string; label: string; views: ViewKey[] }[] = [
  {
    id: "basico",
    label: "Básico · operación diaria",
    views: ["mesas", "caja", "caja_propia", "cocina", "menu", "carta", "propinas", "premios"],
  },
  {
    id: "pro",
    label: "Pro · + arqueo de caja e insumos",
    views: [
      "mesas",
      "caja",
      "caja_propia",
      "cocina",
      "menu",
      "carta",
      "propinas",
      "premios",
      "cortes",
      "inventario",
      "inventario_ver",
      "dashboard",
    ],
  },
  {
    id: "full",
    label: "Full · todas las vistas",
    views: VIEWS.map((v) => v.key),
  },
];

/** Vistas que el plan del local no incluye (para mostrarlas bloqueadas). */
export function fueraDelPlan(plan: string[] | null | undefined, view: ViewKey): boolean {
  if (!plan || plan.length === 0) return false;
  return !plan.includes(view);
}

export interface AppSession {
  kind: "admin" | "staff";
  id: string;
  name: string;
  role: AppRole;
  /** Rol global de plataforma, cuando la sesión pertenece al equipo SaaS. */
  platformRole?: PlatformRole;
  views: ViewKey[];
  /** Tenant resuelto por staff_login; sólo viene en sesiones de personal. */
  sucursalSlug?: string | null;
  sucursalNombre?: string | null;
}

/* ==================================================================
 * Reglas de acceso
 *
 * Dos capas que NO se pisan:
 *  1. TECHO DEL ROL: lo máximo que ese rol puede hacer, pase lo que pase.
 *  2. VISTAS ASIGNADAS: dentro de ese techo, el jefe prende o apaga vistas.
 *
 * Antes bastaba con tener una vista marcada para actuar como si fueras
 * jefe; ahora una vista nunca sube el techo del rol.
 * ================================================================== */

/** Acciones sensibles del local (más finas que las vistas). */
export type Capability =
  | "equipo" // crear personas, cambiar roles y permisos
  | "menu_editar" // precios, platos y carta
  | "finanzas_sucursal" // sólo márgenes, costos y reportes de esta sucursal
  | "cobrar_todas"
  | "cobrar_propias"
  | "anular" // anular ventas y líneas ya enviadas
  | "descuentos" // aplicar premios y cupones
  | "aprobar_descuentos"
  | "caja_arqueo" // abrir, cerrar y cuadrar caja
  | "inventario_editar"
  | "inventario_ver"
  | "mesas_crear"
  | "mesas_todas"
  | "mesas_propias"
  | "cocina"
  | "impresoras"
  | "logs";

/** Techo de cada rol. Nada fuera de esta lista, ni con vistas asignadas. */
const ROLE_CAPS: Record<AppRole, Capability[]> = {
  admin: [
    "equipo",
    "menu_editar",
    "finanzas_sucursal",
    "cobrar_todas",
    "cobrar_propias",
    "anular",
    "descuentos",
    "aprobar_descuentos",
    "caja_arqueo",
    "inventario_editar",
    "inventario_ver",
    "mesas_crear",
    "mesas_todas",
    "mesas_propias",
    "cocina",
    "impresoras",
    "logs",
  ],
  encargado: [
    "cobrar_todas",
    "cobrar_propias",
    "anular",
    "descuentos",
    "aprobar_descuentos",
    "caja_arqueo",
    "inventario_editar",
    "inventario_ver",
    "mesas_crear",
    "mesas_todas",
    "mesas_propias",
    "cocina",
  ],
  garzon: ["cobrar_propias", "descuentos", "mesas_crear", "mesas_propias"],
  cocina: ["cocina", "inventario_ver", "mesas_crear"],
};

/** Vistas que un rol jamás puede tener, aunque se las marquen por error. */
const ROLE_VIEW_CEILING: Record<AppRole, ViewKey[] | null> = {
  admin: null, // sin techo: manda en el local
  encargado: [
    "mesas",
    "caja",
    "caja_propia",
    "cocina",
    "inventario",
    "inventario_ver",
    "carta",
    "propinas",
    "premios",
    "cortes",
    "dashboard",
  ],
  garzon: ["mesas", "caja_propia", "carta", "propinas", "premios"],
  cocina: ["cocina", "carta", "inventario_ver"],
};

/** ¿La vista está dentro del techo del rol? */
export function dentroDelRol(role: AppRole, view: ViewKey): boolean {
  const techo = ROLE_VIEW_CEILING[role];
  return !techo || techo.includes(view);
}

/**
 * El jefe de local ve todo lo que su plan incluye. El resto ve exactamente
 * las vistas que le asignaron, siempre dentro del techo de su rol. Las
 * cuentas antiguas sin lista caen en las vistas por defecto de su rol.
 */
function permite(session: AppSession, view: ViewKey): boolean {
  if (session.role === "admin") return true;
  if (!dentroDelRol(session.role, view)) return false;
  const lista = session.views.length ? session.views : DEFAULT_VIEWS[session.role];
  return lista.includes(view);
}

export function canView(session: AppSession | null, view: ViewKey): boolean {
  if (!session) return false;
  return permite(session, view);
}

/** ¿Puede realizar esta acción sensible? */
export function can(session: AppSession | null, cap: Capability): boolean {
  if (!session) return false;
  if (!ROLE_CAPS[session.role].includes(cap)) return false;
  // Las acciones de caja e insumos además dependen de la vista asignada.
  if (cap === "cobrar_todas" || cap === "anular" || cap === "caja_arqueo")
    return permite(session, "caja");
  if (cap === "cobrar_propias") return permite(session, "caja") || permite(session, "caja_propia");
  if (cap === "inventario_editar") return permite(session, "inventario");
  if (cap === "inventario_ver")
    return permite(session, "inventario") || permite(session, "inventario_ver");
  if (cap === "finanzas_sucursal") return permite(session, "finanzas_sucursal");
  if (cap === "menu_editar") return permite(session, "menu");
  if (cap === "impresoras") return permite(session, "impresoras");
  if (cap === "logs") return permite(session, "logs");
  if (cap === "cocina") return permite(session, "cocina");
  return true;
}

/** ¿Es el jefe del local? (único que administra al equipo) */
export function esJefe(session: AppSession | null): boolean {
  return session?.role === "admin";
}

/** Jefe o encargado: manda en el piso durante el turno. */
export function esMando(session: AppSession | null): boolean {
  return session?.role === "admin" || session?.role === "encargado";
}

/** ¿Puede cambiarle el rol a esta persona? Nadie toca a su mismo nivel. */
export function puedeAdministrarA(session: AppSession | null, otro: AppRole): boolean {
  if (!session) return false;
  return ROLE_RANK[session.role] > ROLE_RANK[otro];
}

/** Roles que esta persona puede asignar. */
export function rolesAsignables(session: AppSession | null): AppRole[] {
  if (!session) return [];
  return ROLES.filter((r) => puedeAdministrarA(session, r));
}

/** ¿Puede cobrar en caja? (completa o sólo sus propias mesas) */
export function cajaMode(session: AppSession | null): "full" | "own" | "none" {
  if (!session) return "none";
  if (can(session, "cobrar_todas")) return "full";
  if (can(session, "cobrar_propias")) return "own";
  return "none";
}

/**
 * Acceso al inventario: "edit" (permiso completo), "view" (sólo consultar el
 * stock) o "none".
 */
export function inventoryMode(session: AppSession | null): "edit" | "view" | "none" {
  if (!session) return "none";
  if (can(session, "inventario_editar")) return "edit";
  if (can(session, "inventario_ver")) return "view";
  return "none";
}

/**
 * Un garzón sólo puede intervenir sus propias mesas (o las que no tienen
 * dueño). Jefe y encargado pueden operar todas. Cocina, ninguna.
 */
export function canOperateTable(
  session: AppSession | null,
  table: { waiterId: string | null } | undefined | null,
): boolean {
  if (!session || !table) return false;
  if (session.platformRole === "superadmin") return true;
  if (can(session, "mesas_todas")) return true;
  if (session.role === "cocina") return false;
  return !table.waiterId || table.waiterId === session.id;
}

export function tableBlockedMessage(waiterName: string | null): string {
  return waiterName
    ? `Esta mesa la atiende ${waiterName}. Sólo el jefe de local o el encargado de turno pueden intervenirla.`
    : "Esta mesa está asignada a otro garzón. Pídele al encargado de turno que te la traspase.";
}

/* ---------- Avisos claros cuando algo está bloqueado ---------- */

export interface Bloqueo {
  titulo: string;
  detalle: string;
  /** A quién hay que pedirle el acceso. */
  pedirA: string;
}

/**
 * Explica por qué una vista está cerrada. Distingue tres motivos, que antes
 * salían todos con el mismo texto genérico:
 *  - el plan del local no la incluye  → hablar con el proveedor
 *  - el rol no llega a esa vista      → no se puede asignar, hay que cambiar el rol
 *  - el rol llega, pero no se la dieron → pedírsela al jefe de local
 */
export function explicarBloqueo(
  session: AppSession | null,
  view: ViewKey,
  plan?: string[] | null,
): Bloqueo {
  const nombre = VIEWS.find((v) => v.key === view)?.label ?? "esta sección";
  if (!session) {
    return {
      titulo: "Necesitas iniciar tu turno",
      detalle: `Para entrar a ${nombre} tienes que ingresar con tu PIN o tu correo.`,
      pedirA: "Pídele tu PIN al jefe de local.",
    };
  }
  if (fueraDelPlan(plan, view)) {
    return {
      titulo: `${nombre} no está en el plan del local`,
      detalle: `El restaurante contrató un plan que no incluye ${nombre.toLowerCase()}.`,
      pedirA: "Se activa contratándola con el proveedor del sistema.",
    };
  }
  if (!dentroDelRol(session.role, view)) {
    return {
      titulo: `${nombre} no corresponde a tu rol`,
      detalle: `Como ${ROLE_LABEL[session.role].toLowerCase()} no puedes entrar a ${nombre.toLowerCase()}, aunque te marquen el permiso.`,
      pedirA: "Si necesitas entrar, el jefe de local debe cambiarte de rol.",
    };
  }
  return {
    titulo: `Todavía no tienes ${nombre.toLowerCase()}`,
    detalle: `Tu rol (${ROLE_LABEL[session.role]}) sí puede usar ${nombre.toLowerCase()}, pero no te la han asignado.`,
    pedirA: "Pídesela al jefe de local en Panel admin → Empleados.",
  };
}

/** Texto corto para avisar que una acción está fuera del alcance del rol. */
export function motivoAccion(session: AppSession | null, cap: Capability): string {
  const textos: Record<Capability, string> = {
    equipo: "administrar al equipo",
    menu_editar: "cambiar la carta y los precios",
    finanzas_sucursal: "ver finanzas y márgenes de esta sucursal",
    cobrar_todas: "cobrar cualquier mesa",
    cobrar_propias: "cobrar mesas",
    anular: "anular ventas",
    descuentos: "aplicar descuentos",
    aprobar_descuentos: "aprobar descuentos",
    caja_arqueo: "abrir, cerrar y cuadrar la caja",
    inventario_editar: "modificar insumos",
    inventario_ver: "ver insumos",
    mesas_crear: "crear mesas y sectores",
    mesas_todas: "intervenir mesas de otros",
    mesas_propias: "atender mesas",
    cocina: "usar la pantalla de cocina",
    impresoras: "configurar impresoras",
    logs: "ver los registros",
  };
  const que = textos[cap];
  if (!session) return `Inicia tu turno para ${que}.`;
  const rol = ROLE_LABEL[session.role];
  if (!ROLE_CAPS[session.role].includes(cap))
    return `Un ${rol.toLowerCase()} no puede ${que}. Pídeselo al ${session.role === "admin" ? "proveedor" : "jefe de local"}.`;
  return `Tienes el rol de ${rol}, pero no te asignaron el permiso para ${que}. Pídeselo al jefe de local.`;
}
