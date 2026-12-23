/**
 * Traductor de errores de la base a español de mostrador.
 *
 * Antes el mostrador veía el texto crudo de Postgres: "PIN_INVALIDO: PIN
 * incorrecto o empleado inactivo", "function public.pos_checkout(...) is not
 * unique", "duplicate key value violates unique constraint ...". Eso no le
 * dice a nadie qué hacer. Acá se traduce UNA vez y todas las pantallas usan
 * el mismo mensaje.
 *
 * Reglas:
 * - Cada mensaje dice qué pasó y qué hacer ahora.
 * - Los prefijos técnicos (PIN_INVALIDO:, PERMISO_DENEGADO:) nunca llegan al
 *   usuario, pero sí quedan en los logs de sesión.
 * - Si no se reconoce el error, se limpia el prefijo y se muestra el texto
 *   original: mejor un mensaje imperfecto que un "Error" mudo.
 */

export interface DbErrorLike {
  message?: string | null | undefined;
  code?: string | null | undefined;
  details?: string | null | undefined;
  hint?: string | null | undefined;
}

/** Familia del problema: sirve para decidir el tono del aviso. */
export type DbErrorKind =
  | "pin"
  | "bloqueo"
  | "sesion"
  | "permiso"
  | "validacion"
  | "duplicado"
  | "conflicto"
  | "instalacion"
  | "conexion"
  | "desconocido";

export interface DbErrorInfo {
  kind: DbErrorKind;
  /** Texto para el usuario. */
  message: string;
  /** Etiqueta corta para logs/analítica (nunca se muestra sola). */
  tag: string;
  /** ¿Vale la pena que el usuario reintente tal cual? */
  retryable: boolean;
}

function raw(error: DbErrorLike | null | undefined): string {
  if (!error) return "";
  return [error.message, error.details, error.hint].filter(Boolean).join(" · ");
}

function has(text: string, ...needles: string[]): boolean {
  const t = text.toLowerCase();
  return needles.some((n) => t.includes(n.toLowerCase()));
}

/** Quita el prefijo tipo `CLAVE_TECNICA:` del mensaje del servidor. */
export function stripCode(message: string): string {
  return message.replace(/^[A-ZÁÉÍÓÚÑ_]{4,}:\s*/, "").trim();
}

const UNKNOWN = "No se pudo completar la operación. Intenta de nuevo.";

/** Clasifica y traduce un error de Supabase/Postgres. */
export function describeDbError(error: DbErrorLike | null | undefined): DbErrorInfo {
  if (!error) return { kind: "desconocido", message: UNKNOWN, tag: "sin_error", retryable: true };

  const text = raw(error);
  const code = (error.code ?? "").toUpperCase();

  // --- Red / servidor caído ------------------------------------------------
  if (
    has(text, "failed to fetch", "networkerror", "network request failed", "load failed") ||
    code === "ECONNREFUSED" ||
    code === "53300" ||
    code === "57014" ||
    code === "08006" ||
    code === "08003"
  ) {
    return {
      kind: "conexion",
      tag: "sin_conexion",
      retryable: true,
      message:
        "Se nos cortó la señal un momento 🛰️. Lo que hagas queda guardado en el equipo y se enviará solo al volver la conexión.",
    };
  }

  // --- Ingreso de administrador (correo y contraseña) --------------------
  if (has(text, "invalid login credentials", "invalid_credentials")) {
    return {
      kind: "pin",
      tag: "credenciales_admin",
      retryable: true,
      message: "Correo o contraseña incorrectos.",
    };
  }
  if (has(text, "email not confirmed")) {
    return {
      kind: "pin",
      tag: "correo_sin_confirmar",
      retryable: false,
      message: "Ese correo todavía no está confirmado. Revisa tu bandeja de entrada.",
    };
  }
  if (has(text, "too many requests", "rate limit", "over_request_rate_limit")) {
    return {
      kind: "bloqueo",
      tag: "demasiados_intentos",
      retryable: false,
      message: "Demasiados intentos seguidos. Espera un momento antes de volver a probar.",
    };
  }

  // --- Ingreso con PIN -----------------------------------------------------
  if (has(text, "RUT_BLOQUEADO")) {
    return {
      kind: "bloqueo",
      tag: "rut_bloqueado",
      retryable: false,
      message: "Hubo demasiadas consultas seguidas. Espera 15 minutos y vuelve a intentar.",
    };
  }
  if (has(text, "RUT_INVALIDO")) {
    return {
      kind: "validacion",
      tag: "rut_invalido",
      retryable: true,
      message: "El RUT no es válido. Revísalo con su dígito verificador.",
    };
  }
  if (has(text, "RUT_YA_ASIGNADO_EN_SUCURSAL")) {
    return {
      kind: "duplicado",
      tag: "rut_duplicado",
      retryable: false,
      message: "Ese RUT ya está asignado a otra persona de este local.",
    };
  }
  if (has(text, "PIN_YA_ASIGNADO_EN_SUCURSAL")) {
    return {
      kind: "duplicado",
      tag: "pin_duplicado_sucursal",
      retryable: false,
      message: "Ese PIN ya está en uso en este local. Elige otro.",
    };
  }
  if (has(text, "PERSONAL_NO_ENCONTRADO")) {
    return {
      kind: "validacion",
      tag: "personal_no_encontrado",
      retryable: true,
      message: "Ese integrante ya no está disponible. Actualiza la lista e inténtalo de nuevo.",
    };
  }
  if (has(text, "SUCURSAL_NO_ENCONTRADA")) {
    return {
      kind: "validacion",
      tag: "sucursal_no_encontrada",
      retryable: true,
      message: "La sucursal ya no está disponible. Actualiza el panel.",
    };
  }
  if (has(text, "PERSONAL_NO_PUEDE_CRUZAR_TENANT")) {
    return {
      kind: "permiso",
      tag: "cruce_tenant_bloqueado",
      retryable: false,
      message: "No puedes mover personal entre clientes o tenants distintos.",
    };
  }
  if (has(text, "RUT_NO_DISPONIBLE")) {
    return {
      kind: "instalacion",
      tag: "rut_no_disponible",
      retryable: false,
      message:
        "No se pudo localizar al personal. Avisa al administrador para revisar la configuración.",
    };
  }
  if (has(text, "PIN_INVALIDO")) {
    if (has(text, "6 y 8", "dígitos")) {
      return {
        kind: "pin",
        tag: "pin_formato",
        retryable: true,
        message: "El PIN tiene entre 6 y 8 dígitos. Vuelve a marcarlo.",
      };
    }
    return {
      kind: "pin",
      tag: "pin_incorrecto",
      retryable: true,
      message: "PIN incorrecto o empleado inactivo. Revísalo o pide ayuda a un administrador.",
    };
  }

  if (has(text, "BLOQUEADO")) {
    const red = has(text, "esta red");
    return {
      kind: "bloqueo",
      tag: red ? "bloqueo_red" : "bloqueo_equipo",
      retryable: false,
      message: red
        ? "Demasiados intentos fallidos desde el local. Espera 15 minutos o pide a un administrador que te ingrese."
        : "Este equipo quedó bloqueado por 5 intentos fallidos. Espera 15 minutos o pide ayuda a un administrador.",
    };
  }

  // --- Turno / token -------------------------------------------------------
  // Ojo: sólo las claves explícitas del servidor cierran el turno. Antes
  // bastaba con que el texto dijera "token" y eso expulsaba al cajero cuando
  // PostgREST devolvía la firma de la función (que incluye `p_token`), por
  // ejemplo al cobrar segmentado con una base a medio actualizar.
  if (
    has(text, "SESION_INVALIDA", "TOKEN_INVALIDO", "TOKEN_EXPIRADO", "SESSION_EXPIRED") ||
    has(text, "turno expiró", "turno expiro", "turno fue cerrado")
  ) {
    return {
      kind: "sesion",
      tag: "turno_invalido",
      retryable: false,
      message: "Tu turno expiró o fue cerrado. Vuelve a ingresar con tu PIN.",
    };
  }

  // --- Permisos ------------------------------------------------------------
  if (has(text, "PERMISO_DENEGADO") || code === "42501") {
    if (has(text, "mesas que atiendes")) {
      return {
        kind: "permiso",
        tag: "mesa_ajena",
        retryable: false,
        message: "Esa mesa la atiende otro garzón: sólo caja o un administrador puede cobrarla.",
      };
    }
    return {
      kind: "permiso",
      tag: "sin_permiso",
      retryable: false,
      message: "Tu perfil no tiene permiso para esta acción. Pídesela a un administrador.",
    };
  }

  if (has(text, "ERROR_CONCURRENCIA")) {
    return {
      kind: "conflicto",
      tag: "crud_concurrencia",
      retryable: true,
      message: "Otra operación modificó el personal. Actualiza la lista y vuelve a intentar.",
    };
  }

  // --- Reglas de negocio del cobro ----------------------------------------
  if (has(text, "no cuadran con el total")) {
    return {
      kind: "validacion",
      tag: "medios_no_cuadran",
      retryable: true,
      message:
        "Los montos por medio de pago no suman el total de la boleta. Revisa los tramos antes de cobrar.",
    };
  }
  if (has(text, "Mesa no encontrada")) {
    return {
      kind: "validacion",
      tag: "mesa_inexistente",
      retryable: false,
      message: "Esa mesa ya no existe. Refresca la pantalla de mesas.",
    };
  }
  if (has(text, "No hay un pedido abierto")) {
    return {
      kind: "validacion",
      tag: "sin_pedido",
      retryable: false,
      message: "Esta mesa no tiene un pedido abierto: puede que ya se haya cobrado.",
    };
  }
  if (has(text, "caja", "sesión de caja") && has(text, "cerrada", "abre la caja")) {
    return {
      kind: "validacion",
      tag: "caja_cerrada",
      retryable: false,
      message: "La caja está cerrada. Ábrela antes de mover plata.",
    };
  }

  // --- Choques de datos ----------------------------------------------------
  if (code === "23505" || has(text, "duplicate key", "unique constraint")) {
    return {
      kind: "duplicado",
      tag: "duplicado",
      retryable: false,
      message: "Esto ya estaba registrado: no se cobró ni se guardó dos veces.",
    };
  }
  if (code === "40P01" || code === "55P03" || has(text, "deadlock", "could not obtain lock")) {
    return {
      kind: "conflicto",
      tag: "mesa_ocupada",
      retryable: true,
      message:
        "Otro equipo está trabajando en esta mesa justo ahora. Espera unos segundos y repite.",
    };
  }
  if (code === "23503" && has(text, "tiene un pedido abierto")) {
    return {
      kind: "conflicto",
      tag: "mesa_con_pedido_abierto",
      retryable: false,
      message:
        "No se puede eliminar esta mesa mientras tenga un pedido abierto. Cóbralo o ciérralo primero.",
    };
  }
  if (code === "23503" && has(text, "pedido(s) abierto", "pedidos abiertos")) {
    return {
      kind: "conflicto",
      tag: "sector_con_pedidos_abiertos",
      retryable: false,
      message:
        "No se puede eliminar este sector mientras tenga pedidos abiertos. Cóbralos o ciérralos primero.",
    };
  }
  if (code === "23503" || has(text, "foreign key")) {
    return {
      kind: "conflicto",
      tag: "referencia",
      retryable: false,
      message: "No se puede guardar porque depende de un dato que ya no existe. Refresca y repite.",
    };
  }

  // --- Base a medio instalar ----------------------------------------------
  // 42725 = función ambigua (dos versiones del mismo nombre)
  // 42883 = función inexistente · PGRST202 = la API no encuentra la función
  // 42702 = columna ambigua dentro de una función (arreglo pendiente en SQL)
  // 42P13 / 42804 = la función quedó con otra firma o otro tipo de salida
  if (
    code === "42725" ||
    code === "42883" ||
    code === "PGRST202" ||
    code === "PGRST204" ||
    code === "42P01" ||
    code === "42703" ||
    code === "42702" ||
    code === "42P13" ||
    code === "42804" ||
    has(
      text,
      "is not unique",
      "could not choose a best candidate function",
      "does not exist",
      "is ambiguous",
      "cannot change return type",
    )
  ) {
    // Caso más común hoy: falta `pos_checkout` (cobro simple o segmentado).
    // La historia aplicable vive en supabase/migrations; no enviamos al equipo
    // a ejecutar snapshots históricos desde la interfaz.
    const falta = has(text, "pos_checkout")
      ? "Avisa al administrador: falta aplicar la migración canónica de checkout en supabase/migrations."
      : "Avisa al administrador: falta aplicar la última migración pendiente de supabase/migrations.";

    return {
      kind: "instalacion",
      tag: "base_desactualizada",
      retryable: false,
      message: `El servidor quedó a medio actualizar y rechazó la operación. ${falta}`,
    };
  }

  const clean = stripCode(error.message ?? "");
  return {
    kind: "desconocido",
    tag: "desconocido",
    retryable: true,
    message: clean || UNKNOWN,
  };
}

/** Mensaje listo para mostrar (toast, cartel de error, etc.). */
export function dbErrorMessage(error: DbErrorLike | null | undefined): string {
  return describeDbError(error).message;
}

/** Igual que `dbErrorMessage`, pero acepta cualquier cosa capturada en un catch. */
export function anyErrorMessage(e: unknown, fallback = UNKNOWN): string {
  if (!e) return fallback;
  if (e instanceof Error)
    return dbErrorMessage({ message: e.message, code: (e as { code?: string }).code });
  if (typeof e === "string") return dbErrorMessage({ message: e });
  if (typeof e === "object") return dbErrorMessage(e as DbErrorLike);
  return fallback;
}

/** ¿Este error debe expulsar del turno? Sólo el de sesión, no el de PIN. */
export function isExpiredSession(error: DbErrorLike | null | undefined): boolean {
  return describeDbError(error).kind === "sesion";
}
