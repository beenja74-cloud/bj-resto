import { beforeEach, describe, expect, it, vi } from "vitest";

const { buscarClienteQr, listarBeneficiosCliente, fidelidadConfig } = vi.hoisted(() => ({
  buscarClienteQr: vi.fn(),
  listarBeneficiosCliente: vi.fn(),
  fidelidadConfig: vi.fn(),
}));

vi.mock("@/lib/fidelidad", () => ({
  buscarClienteQr,
  listarBeneficiosCliente,
  fidelidadConfig,
}));

import {
  consultarClienteQr,
  errorQrNoCompatible,
  esQrDeMesa,
  fechaActual,
  valorQr,
} from "@/lib/cliente-qr-search";

const cliente = {
  id: "cliente-1",
  nombre: "Ana Pérez",
  telefono: "+56912345678",
  email: "ana@example.com",
  sellos: 7,
  visitas: 4,
  premios: 1,
} as never;

describe("ClienteQrPanel · helpers y consulta", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("extrae teléfono o correo desde URLs QR y conserva payloads simples", () => {
    expect(valorQr("https://bjresto.com/club?telefono=%2B56912345678")).toBe("+56912345678");
    expect(valorQr("https://bjresto.com/club?phone=56987654321")).toBe("56987654321");
    expect(valorQr("https://bjresto.com/club?email=ana%40example.com")).toBe("ana@example.com");
    expect(valorQr("  56911112222  ")).toBe("56911112222");
    expect(valorQr("https://bjresto.com/club")).toBe("");
    expect(valorQr("   ")).toBe("");
  });

  it("genera el banner con día, fecha, mes y año en español", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-25T12:00:00.000Z"));
    const date = fechaActual();
    expect(date).toContain("viernes");
    expect(date).toContain("25");
    expect(date).toContain("diciembre");
    expect(date).toContain("2026");
    vi.useRealTimers();
  });

  it("no consulta Supabase con un QR vacío", async () => {
    await expect(consultarClienteQr("  ")).resolves.toEqual({
      query: "",
      cliente: null,
      beneficios: [],
      config: null,
      error: null,
    });
    expect(buscarClienteQr).not.toHaveBeenCalled();
  });

  it("identifica los QR de mesa y no los consulta como clientes", async () => {
    const tableQr = "https://bjresto.com/carta?mesa=12";
    expect(esQrDeMesa(tableQr)).toBe(true);
    expect(esQrDeMesa("Mesa 12")).toBe(true);
    expect(esQrDeMesa("Mesa T2")).toBe(true);
    expect(valorQr(tableQr)).toBe("");
    expect(errorQrNoCompatible(tableQr)).toMatch(/corresponde a una mesa/i);
    await expect(consultarClienteQr(tableQr)).resolves.toMatchObject({ query: "", cliente: null });
    await expect(consultarClienteQr("Mesa T2")).resolves.toMatchObject({
      query: "",
      cliente: null,
    });
    expect(buscarClienteQr).not.toHaveBeenCalled();
  });

  it("explica cuando un QR no trae identidad de cliente", () => {
    expect(errorQrNoCompatible("https://bjresto.com/club")).toMatch(
      /no incluye teléfono o correo/i,
    );
  });

  it("devuelve nombre y sólo beneficios activos del cliente reconocido", async () => {
    buscarClienteQr.mockResolvedValue({ clientes: [cliente], error: null });
    listarBeneficiosCliente.mockResolvedValue([
      { id: "activo", nombre: "Beneficio activo", activo: true, recompensa: "Postre" },
      { id: "inactivo", nombre: "Beneficio antiguo", activo: false, recompensa: "Café" },
    ]);
    fidelidadConfig.mockResolvedValue({ activo: true, meta: 10, premio: "Postre gratis" });

    await expect(
      consultarClienteQr("https://bjresto.com/club?telefono=56912345678"),
    ).resolves.toMatchObject({
      query: "56912345678",
      cliente,
      beneficios: [{ id: "activo" }],
      config: { activo: true, meta: 10 },
      error: null,
    });
    expect(buscarClienteQr).toHaveBeenCalledWith("56912345678");
    expect(listarBeneficiosCliente).toHaveBeenCalledOnce();
    expect(fidelidadConfig).toHaveBeenCalledOnce();
  });

  it("informa cuando el QR es válido pero no corresponde a un cliente", async () => {
    buscarClienteQr.mockResolvedValue({ clientes: [], error: null });
    await expect(consultarClienteQr("56900000000")).resolves.toMatchObject({
      cliente: null,
      beneficios: [],
      config: null,
      error: "No encontramos un cliente con ese QR, teléfono o correo en esta sucursal.",
    });
    expect(listarBeneficiosCliente).not.toHaveBeenCalled();
    expect(fidelidadConfig).not.toHaveBeenCalled();
  });

  it("propaga el error de fidelidad para que la vista muestre un estado de alerta", async () => {
    buscarClienteQr.mockResolvedValue({ clientes: [], error: "Falta aplicar la migración" });
    await expect(consultarClienteQr("56900000000")).rejects.toThrow("Falta aplicar la migración");
  });
});
