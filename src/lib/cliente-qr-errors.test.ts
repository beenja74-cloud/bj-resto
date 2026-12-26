import { describe, expect, it } from "vitest";
import { resolverErrorClienteQr } from "./cliente-qr-errors";

describe("resolverErrorClienteQr", () => {
  it("traduce permisos de cámara a una acción clara y un código estable", () => {
    expect(resolverErrorClienteQr("camera", { name: "NotAllowedError" })).toMatchObject({
      code: "QR_CAMERA_PERMISSION_DENIED",
      category: "permiso",
      retryable: true,
    });
  });

  it("distingue cámara ausente u ocupada", () => {
    expect(resolverErrorClienteQr("camera", { name: "NotFoundError" })).toMatchObject({
      code: "QR_CAMERA_NOT_FOUND",
      retryable: false,
    });
    expect(resolverErrorClienteQr("camera", { name: "NotReadableError" })).toMatchObject({
      code: "QR_CAMERA_BUSY",
      retryable: true,
    });
  });

  it("explica navegador no compatible y expiración de escaneo", () => {
    expect(resolverErrorClienteQr("scanner", new Error("UNSUPPORTED"))).toMatchObject({
      code: "QR_SCANNER_UNSUPPORTED",
      retryable: false,
    });
    expect(resolverErrorClienteQr("scanner", new Error("QR_SCAN_TIMEOUT"))).toMatchObject({
      code: "QR_SCAN_TIMEOUT",
      retryable: true,
    });
  });

  it("separa QR de mesa y QR sin identidad compatible", () => {
    expect(resolverErrorClienteQr("identity", new Error("QR_TABLE_CODE"))).toMatchObject({
      code: "QR_TABLE_NOT_CUSTOMER",
      category: "validacion",
    });
    expect(resolverErrorClienteQr("identity", new Error("QR_IDENTITY_MISSING"))).toMatchObject({
      code: "QR_CUSTOMER_IDENTITY_MISSING",
      category: "validacion",
    });
  });

  it("guía al cliente a su portal para una asociación nueva, sin exponer el dato escaneado", () => {
    const failure = resolverErrorClienteQr(
      "association",
      new Error("CLIENT_PROFILE_NOT_FOUND 56912345678 ana@example.com"),
    );
    expect(failure).toMatchObject({
      code: "CLIENT_PROFILE_NOT_FOUND",
      category: "validacion",
      retryable: false,
    });
    expect(failure.message).not.toContain("56912345678");
    expect(failure.message).not.toContain("ana@example.com");
  });

  it("clasifica fallas de red y permisos del RPC sin copiar el mensaje crudo", () => {
    expect(resolverErrorClienteQr("lookup", new TypeError("Failed to fetch"))).toMatchObject({
      code: "CLIENT_LOOKUP_FAILED",
      category: "sin_conexion",
      retryable: true,
    });
    expect(
      resolverErrorClienteQr("lookup", { code: "42501", message: "personal data leaked" }),
    ).toMatchObject({
      code: "CLIENT_LOOKUP_FAILED",
      category: "permiso",
      retryable: false,
    });
  });
});
