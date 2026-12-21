import { describe, expect, it } from "vitest";
import { anyErrorMessage, describeDbError, isExpiredSession, stripCode } from "./db-errors";

describe("describeDbError", () => {
  it("traduce RUT inválido y RUT ya asignado sin mostrar claves técnicas", () => {
    expect(describeDbError({ message: "RUT_BLOQUEADO", code: "28000" }).tag).toBe("rut_bloqueado");
    expect(describeDbError({ message: "RUT_INVALIDO", code: "22023" }).message).toContain(
      "dígito verificador",
    );
    const duplicate = describeDbError({ message: "RUT_YA_ASIGNADO_EN_SUCURSAL", code: "23505" });
    expect(duplicate.tag).toBe("rut_duplicado");
    expect(duplicate.message).toContain("ya está asignado");
    expect(duplicate.message).not.toContain("RUT_YA_ASIGNADO");
  });

  it("traduce el PIN incorrecto sin cerrar el turno", () => {
    const info = describeDbError({
      message: "PIN_INVALIDO: PIN incorrecto o empleado inactivo",
      code: "28000",
    });
    expect(info.kind).toBe("pin");
    expect(info.message).toContain("PIN incorrecto");
    expect(info.message).not.toContain("PIN_INVALIDO");
    expect(isExpiredSession({ message: info.message })).toBe(false);
    expect(describeDbError({ message: "PIN_INVALIDO" }).kind).toBe("pin");
    expect(describeDbError({ message: "BLOQUEADO" }).kind).toBe("bloqueo");
  });

  it("traduce los conflictos y estados del CRUD de personal", () => {
    expect(describeDbError({ message: "PIN_YA_ASIGNADO_EN_SUCURSAL" }).tag).toBe(
      "pin_duplicado_sucursal",
    );
    expect(describeDbError({ message: "PERSONAL_NO_ENCONTRADO" }).retryable).toBe(true);
    expect(describeDbError({ message: "SUCURSAL_NO_ENCONTRADA" }).tag).toBe(
      "sucursal_no_encontrada",
    );
    expect(describeDbError({ message: "PERSONAL_NO_PUEDE_CRUZAR_TENANT" }).kind).toBe(
      "permiso",
    );
    expect(describeDbError({ message: "ERROR_CONCURRENCIA" }).retryable).toBe(true);
  });

  it("distingue el PIN mal escrito del formato inválido", () => {
    const info = describeDbError({
      message: "PIN_INVALIDO: el PIN debe tener entre 6 y 8 dígitos",
      code: "28000",
    });
    expect(info.tag).toBe("pin_formato");
  });

  it("separa bloqueo por equipo y por red", () => {
    expect(
      describeDbError({ message: "BLOQUEADO: demasiados intentos fallidos en este equipo." }).tag,
    ).toBe("bloqueo_equipo");
    expect(
      describeDbError({ message: "BLOQUEADO: demasiados intentos fallidos desde esta red." }).tag,
    ).toBe("bloqueo_red");
  });

  it("sólo SESION_INVALIDA cierra el turno", () => {
    const info = describeDbError({
      message: "SESION_INVALIDA: tu turno expiró o fue cerrado.",
      code: "28000",
    });
    expect(info.kind).toBe("sesion");
    expect(isExpiredSession({ message: "SESION_INVALIDA: x", code: "28000" })).toBe(true);
    expect(isExpiredSession({ message: "BLOQUEADO: x", code: "28000" })).toBe(false);
  });

  it("explica la mesa ajena y el permiso genérico", () => {
    expect(
      describeDbError({
        message: "PERMISO_DENEGADO: sólo puedes cobrar las mesas que atiendes",
        code: "42501",
      }).tag,
    ).toBe("mesa_ajena");
    expect(
      describeDbError({ message: "new row violates row-level security", code: "42501" }).kind,
    ).toBe("permiso");
  });

  it("avisa cuando los medios de pago no cuadran", () => {
    const info = describeDbError({
      message: "Los medios de pago (12000) no cuadran con el total (13000)",
    });
    expect(info.kind).toBe("validacion");
    expect(info.message).toContain("no suman el total");
  });

  it("explica que no se borra una mesa con pedido abierto", () => {
    const info = describeDbError({
      message: "La mesa M1 tiene un pedido abierto. Ciérralo o cóbralo antes de eliminarla.",
      code: "23503",
    });
    expect(info.kind).toBe("conflicto");
    expect(info.tag).toBe("mesa_con_pedido_abierto");
    expect(info.message).toContain("pedido abierto");
    expect(info.message).toContain("Cóbralo o ciérralo");
    expect(info.message).not.toContain("dato que ya no existe");
  });

  it("explica que no se borra un sector con pedidos abiertos", () => {
    const info = describeDbError({
      message: "Hay 2 pedido(s) abierto(s) en ese sector.",
      code: "23503",
    });
    expect(info.kind).toBe("conflicto");
    expect(info.tag).toBe("sector_con_pedidos_abiertos");
    expect(info.message).toContain("pedidos abiertos");
  });

  it("trata el duplicado como cobro ya registrado", () => {
    const info = describeDbError({
      message: 'duplicate key value violates unique constraint "payments_idempotency_key_key"',
      code: "23505",
    });
    expect(info.kind).toBe("duplicado");
    expect(info.message).toContain("no se cobró");
  });

  it("reconoce los overloads y funciones faltantes como base desactualizada", () => {
    for (const e of [
      { message: "function public.pos_checkout(unknown, ...) is not unique", code: "42725" },
      { message: "Could not find the function public.pos_checkout", code: "PGRST202" },
      { message: 'relation "public.payments" does not exist', code: "42P01" },
    ]) {
      const info = describeDbError(e);
      expect(info.kind).toBe("instalacion");
      expect(info.message).toContain("administrador");
    }
  });

  it("reconoce la caída de red", () => {
    expect(describeDbError({ message: "TypeError: Failed to fetch" }).kind).toBe("conexion");
  });

  it("marca el choque de bloqueos como reintentable", () => {
    const info = describeDbError({ message: "deadlock detected", code: "40P01" });
    expect(info.kind).toBe("conflicto");
    expect(info.retryable).toBe(true);
  });

  it("limpia el prefijo técnico cuando no reconoce el error", () => {
    expect(describeDbError({ message: "OTRA_COSA: pasó algo raro" }).message).toBe(
      "pasó algo raro",
    );
    expect(describeDbError({ message: "" }).message).toContain("No se pudo completar");
    expect(stripCode("CLAVE_LARGA: hola")).toBe("hola");
  });

  it("acepta cualquier cosa capturada en un catch", () => {
    expect(anyErrorMessage(new Error("PIN_INVALIDO: PIN incorrecto"))).toContain("PIN incorrecto");
    expect(anyErrorMessage(null, "nada")).toBe("nada");
  });
});
