export type ClienteQrErrorCategory =
  "sin_conexion" | "permiso" | "validacion" | "conflicto" | "servidor" | "desconocido";

export type ClienteQrErrorPhase = "camera" | "scanner" | "identity" | "lookup" | "association";

export interface ClienteQrFailure {
  code: string;
  category: ClienteQrErrorCategory;
  message: string;
  retryable: boolean;
}

function propertyOf(error: unknown, key: "name" | "code" | "status"): string {
  if (!error || typeof error !== "object" || !(key in error)) return "";
  return String((error as Record<string, unknown>)[key] ?? "");
}

function textOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message?: unknown }).message ?? "");
  }
  return "";
}

function categoryFor(error: unknown): ClienteQrErrorCategory {
  const code = propertyOf(error, "code") || propertyOf(error, "status");
  const message = textOf(error).toLowerCase();
  if (
    /failed to fetch|networkerror|load failed|fetch failed|offline|sin conexi[oó]n/.test(message)
  ) {
    return "sin_conexion";
  }
  if (
    ["42501", "401", "403"].includes(code) ||
    /permission denied|row-level security|not authorized|no autorizad|sin permiso|jwt expired/.test(
      message,
    )
  ) {
    return "permiso";
  }
  if (
    ["23505", "409", "40001"].includes(code) ||
    /duplicate key|duplicad|conflict|conflicto/.test(message)
  ) {
    return "conflicto";
  }
  if (
    /^5\d\d$/.test(code) ||
    /^PGRST/.test(code) ||
    /timeout|internal server|servidor/.test(message)
  ) {
    return "servidor";
  }
  if (
    /^22/.test(code) ||
    ["400", "422"].includes(code) ||
    /invalid input|inv[aá]lid|requerid/.test(message)
  ) {
    return "validacion";
  }
  return "desconocido";
}

/** Traduce fallas de QR a mensajes sanitizados y códigos aptos para la bitácora. */
export function resolverErrorClienteQr(
  phase: ClienteQrErrorPhase,
  cause: unknown,
): ClienteQrFailure {
  const name = propertyOf(cause, "name");
  const message = textOf(cause);
  const normalized = message.toUpperCase();

  if (phase === "camera") {
    if (
      name === "NotAllowedError" ||
      name === "SecurityError" ||
      normalized.includes("SECURE_CONTEXT")
    ) {
      return {
        code: "QR_CAMERA_PERMISSION_DENIED",
        category: "permiso",
        message:
          "No hay permiso para usar la cámara. Permítelo en el navegador o busca al cliente manualmente.",
        retryable: true,
      };
    }
    if (
      name === "NotFoundError" ||
      name === "DevicesNotFoundError" ||
      name === "OverconstrainedError"
    ) {
      return {
        code: "QR_CAMERA_NOT_FOUND",
        category: "validacion",
        message: "No encontramos una cámara disponible. Busca al cliente manualmente.",
        retryable: false,
      };
    }
    if (name === "NotReadableError" || name === "AbortError") {
      return {
        code: "QR_CAMERA_BUSY",
        category: "conflicto",
        message: "La cámara está ocupada por otra aplicación. Ciérrala e inténtalo de nuevo.",
        retryable: true,
      };
    }
    if (normalized.includes("CAMERA_UNAVAILABLE")) {
      return {
        code: "QR_CAMERA_UNAVAILABLE",
        category: "validacion",
        message: "La cámara no está disponible en este navegador o contexto.",
        retryable: false,
      };
    }
    return {
      code: "QR_CAMERA_START_FAILED",
      category: categoryFor(cause),
      message: "No se pudo abrir la cámara. Revisa el permiso o usa la búsqueda manual.",
      retryable: true,
    };
  }

  if (phase === "scanner") {
    if (normalized.includes("UNSUPPORTED") || name === "NotSupportedError") {
      return {
        code: "QR_SCANNER_UNSUPPORTED",
        category: "validacion",
        message: "Este navegador no puede leer QR con la cámara. Busca por teléfono o correo.",
        retryable: false,
      };
    }
    if (normalized.includes("TIMEOUT")) {
      return {
        code: "QR_SCAN_TIMEOUT",
        category: "validacion",
        message:
          "No se reconoció un QR a tiempo. Reintenta con más luz o busca por teléfono/correo.",
        retryable: true,
      };
    }
    return {
      code: "QR_SCAN_FAILED",
      category: categoryFor(cause),
      message: "No pudimos leer el código. Limpia la cámara, mejora la luz e inténtalo de nuevo.",
      retryable: true,
    };
  }

  if (phase === "identity") {
    if (normalized.includes("TABLE")) {
      return {
        code: "QR_TABLE_NOT_CUSTOMER",
        category: "validacion",
        message: "Ese QR corresponde a una mesa, no a un cliente. Escanea el QR de fidelización.",
        retryable: false,
      };
    }
    return {
      code: "QR_CUSTOMER_IDENTITY_MISSING",
      category: "validacion",
      message: "El QR no contiene teléfono o correo compatible. Busca al cliente manualmente.",
      retryable: false,
    };
  }

  if (normalized.includes("CLIENT_PROFILE_NOT_FOUND")) {
    return {
      code: "CLIENT_PROFILE_NOT_FOUND",
      category: "validacion",
      message:
        "No hay una ficha de cliente en este local. Para asociarse, el cliente debe registrarse o vincularse desde su portal con Google y consentimiento.",
      retryable: false,
    };
  }

  const category = categoryFor(cause);
  const messages: Record<ClienteQrErrorCategory, string> = {
    sin_conexion: "No hay conexión. Revisa internet y vuelve a intentar la búsqueda.",
    permiso:
      "Tu sesión no tiene permiso para consultar clientes en este local. Solicita acceso al responsable.",
    validacion: "El dato no es válido para una ficha de cliente de este local.",
    conflicto:
      "No se pudo confirmar una asociación única. Pide al cliente revisar su ficha con el responsable.",
    servidor: "El servicio de clientes no respondió. Inténtalo nuevamente en unos momentos.",
    desconocido:
      "No se pudo completar la consulta del cliente. Inténtalo de nuevo o usa la búsqueda manual.",
  };
  return {
    code: phase === "association" ? "CLIENT_ASSOCIATION_FAILED" : "CLIENT_LOOKUP_FAILED",
    category,
    message: messages[category],
    retryable: category === "sin_conexion" || category === "servidor" || category === "desconocido",
  };
}
