import { useCallback, useEffect, useMemo, useState } from "react";

import {
  cancelarLinea,
  enviarPedido,
  enviarYa,
  fetchEstado,
  fetchLineas,
  fetchMesas,
  liberarPendientes,
  rememberRegistro,
  rememberTable,
  savedRegistro,
  savedTable,
  secondsLeft,
  type AutoservicioEstado,
  type AutoservicioLinea,
  type AutoservicioMesa,
  type RegistroComensal,
} from "@/lib/autoservicio";
import type { CartaTheme } from "@/lib/carta-theme";
import type { MenuItem } from "@/lib/pos-data";

export interface CarritoLinea {
  item: MenuItem;
  qty: number;
}

/**
 * Estado de la pantalla del comensal dentro de la carta pública.
 *
 * Pasos: entra al autoservicio (botón opcional) → identifica su mesa →
 * arma el pedido → revisa el detalle → elige esperar el tiempo de
 * arrepentimiento o mandar ahora. Si el admin pide visto bueno, el pedido
 * queda «esperando confirmación» hasta que admin o cocina responda.
 */
export function useAutoservicio(theme: CartaTheme) {
  const enabled = theme.selfservice_enabled;
  const conBoton = theme.selfservice_button;
  const necesitaVisto = theme.selfservice_approval === "aprobacion";
  const puedeCambiarMesa = theme.selfservice_all_tables;

  const [modo, setModo] = useState(!conBoton);
  const [mesas, setMesas] = useState<AutoservicioMesa[]>([]);
  const [mesa, setMesa] = useState("");
  const [carrito, setCarrito] = useState<CarritoLinea[]>([]);
  const [lineas, setLineas] = useState<AutoservicioLinea[]>([]);
  const [estadoPedido, setEstadoPedido] = useState<AutoservicioEstado | null>(null);
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [revisando, setRevisando] = useState(false);
  const [ahora, setAhora] = useState(() => Date.now());
  // Registro obligatorio del comensal: nombre + mesa (teléfono opcional).
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [registrado, setRegistrado] = useState(false);
  const [errorRegistro, setErrorRegistro] = useState("");
  // El registro vive en una ventana flotante que acompaña la navegación.
  const [registroAbierto, setRegistroAbierto] = useState(false);
  // Mesa que este teléfono ya tenía tomada (para no bloquearse a sí mismo).
  const [mesaPropia, setMesaPropia] = useState("");

  // Datos recordados en este teléfono.
  useEffect(() => {
    if (!enabled) return;
    const r = savedRegistro();
    setNombre(r.nombre);
    setTelefono(r.telefono);
    if (r.nombre.trim().length >= 2 && savedTable()) setRegistrado(true);
  }, [enabled]);

  // Mesa del QR (?mesa=4) o la que se recordó en este teléfono.
  useEffect(() => {
    if (!enabled) return;
    const qr = (new URLSearchParams(window.location.search).get("mesa") ?? "").trim().slice(0, 12);
    const propia = savedTable();
    setMesaPropia(qr || propia);
    const inicial = qr || propia;
    if (inicial) setMesa(inicial);
    // Si el QR ya trae la mesa, entramos directo al autoservicio.
    if (qr) setModo(true);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void fetchMesas().then((m) => {
      if (alive) setMesas(m);
    });
    return () => {
      alive = false;
    };
  }, [enabled]);

  const recargar = useCallback(async () => {
    if (!mesa) return;
    // Nunca se piden datos de una mesa que está tomada por otra persona.
    const propia = mesaPropia.trim().toUpperCase() === mesa.trim().toUpperCase();
    const ocupadaAjena =
      !propia && mesas.some((m) => m.code.toUpperCase() === mesa.toUpperCase() && !m.libre);
    if (ocupadaAjena) {
      setLineas([]);
      setEstadoPedido(null);
      return;
    }
    const [l, e] = await Promise.all([fetchLineas(mesa), fetchEstado(mesa)]);
    setLineas(l);
    setEstadoPedido(e);
  }, [mesa, mesaPropia, mesas]);

  useEffect(() => {
    if (!enabled || !mesa) return;
    void recargar();
    const id = setInterval(() => {
      setAhora(Date.now());
      void liberarPendientes().then(() => recargar());
    }, 10000);
    const tick = setInterval(() => setAhora(Date.now()), 1000);
    return () => {
      clearInterval(id);
      clearInterval(tick);
    };
  }, [enabled, mesa, recargar]);

  /** ¿Esta mesa está tomada por otra persona? */
  const mesaBloqueada = useCallback(
    (code: string) => {
      const c = code.trim().toUpperCase();
      if (!c) return false;
      if (mesaPropia.trim().toUpperCase() === c) return false;
      const m = mesas.find((x) => x.code.toUpperCase() === c);
      return !!m && !m.libre;
    },
    [mesas, mesaPropia],
  );

  const activar = useCallback(() => {
    setModo(true);
    setRegistroAbierto(true);
    setAviso("");
  }, []);

  const abrirRegistro = useCallback(() => {
    setModo(true);
    setRegistroAbierto(true);
  }, []);

  const cerrarRegistro = useCallback(() => setRegistroAbierto(false), []);

  const salir = useCallback(() => {
    setModo(false);
    setRevisando(false);
    setRegistroAbierto(false);
  }, []);

  const elegirMesa = useCallback(
    (code: string) => {
      if (mesaBloqueada(code)) {
        setErrorRegistro(
          "Esa mesa ya está ocupada por otra persona. Elige tu propia mesa o llama a un garzón.",
        );
        return;
      }
      setMesa(code);
      rememberTable(code);
      setMesaPropia(code);
      setModo(true);
      setAviso("");
      setErrorRegistro("");
    },
    [mesaBloqueada],
  );

  /** Guarda el registro del comensal; sin nombre y mesa no se puede pedir. */
  const guardarRegistro = useCallback((): boolean => {
    const n = nombre.trim();
    if (n.length < 2) {
      setErrorRegistro("Escribe tu nombre (al menos 2 letras) para poder pedir.");
      return false;
    }
    if (!mesa) {
      setErrorRegistro("Toca el número de tu mesa para continuar.");
      return false;
    }
    if (mesaBloqueada(mesa)) {
      setErrorRegistro("Esa mesa ya está ocupada por otra persona. Elige tu propia mesa.");
      return false;
    }
    const limpio: RegistroComensal = {
      nombre: n.slice(0, 40),
      telefono: telefono.trim().slice(0, 20),
    };
    setNombre(limpio.nombre);
    setTelefono(limpio.telefono);
    rememberRegistro(limpio);
    // El nombre/teléfono de autoservicio sólo sirve para este pedido. No se
    // copia a la base de clientes sin consentimiento explícito para una finalidad.
    rememberTable(mesa);
    setMesaPropia(mesa);
    setErrorRegistro("");
    setRegistrado(true);
    setRegistroAbierto(false);
    return true;
  }, [nombre, telefono, mesa, mesaBloqueada]);

  /** Volver a la pantalla de datos para corregir nombre, teléfono o mesa. */
  const editarRegistro = useCallback(() => {
    setRegistrado(false);
    setRevisando(false);
    setErrorRegistro("");
    setRegistroAbierto(true);
  }, []);

  /** Volver a elegir mesa (sólo si el admin dejó todas las mesas abiertas). */
  const cambiarMesa = useCallback(() => {
    if (!puedeCambiarMesa) return;
    setMesa("");
    setMesaPropia("");
    setLineas([]);
    setEstadoPedido(null);
    setRevisando(false);
    setRegistrado(false);
    setRegistroAbierto(true);
  }, [puedeCambiarMesa]);

  const agregar = useCallback(
    (item: MenuItem) => {
      if (!registrado) {
        setAviso("Primero completa tus datos: nombre y mesa.");
        setRegistroAbierto(true);
        return;
      }
      setAviso("");
      setCarrito((prev) => {
        const i = prev.findIndex((l) => l.item.id === item.id);
        if (i < 0) return [...prev, { item, qty: 1 }];
        return prev.map((l, n) => (n === i ? { ...l, qty: Math.min(30, l.qty + 1) } : l));
      });
    },
    [registrado],
  );

  const quitar = useCallback((itemId: string) => {
    setCarrito((prev) =>
      prev
        .map((l) => (l.item.id === itemId ? { ...l, qty: l.qty - 1 } : l))
        .filter((l) => l.qty > 0),
    );
  }, []);

  /** Abre el detalle de lo que está pidiendo antes de mandarlo. */
  const revisar = useCallback(() => {
    if (carrito.length === 0) return;
    setRevisando(true);
  }, [carrito.length]);

  const mandar = useCallback(
    async (ahoraMismo = false) => {
      if (!mesa || carrito.length === 0) return;
      if (!registrado || nombre.trim().length < 2) {
        setAviso("Completa tu nombre y tu mesa antes de enviar el pedido.");
        setRegistrado(false);
        return;
      }
      setEnviando(true);
      const { error } = await enviarPedido(
        mesa,
        carrito.map((l) => ({ itemId: l.item.id, qty: l.qty })),
        { nombre: nombre.trim(), telefono: telefono.trim() },
      );
      if (error) {
        setEnviando(false);
        setAviso(error);
        return;
      }
      setCarrito([]);
      setAviso("");
      setRevisando(false);
      if (ahoraMismo) await enviarYa(mesa);
      setEnviando(false);
      await recargar();
    },
    [mesa, carrito, recargar, registrado, nombre, telefono],
  );

  const cancelar = useCallback(
    async (lineId: string) => {
      const ok = await cancelarLinea(lineId);
      if (!ok) setAviso("Ese plato ya salió a cocina, no se puede quitar.");
      await recargar();
    },
    [recargar],
  );

  const mandarYa = useCallback(async () => {
    if (!mesa) return;
    setEnviando(true);
    const error = await enviarYa(mesa);
    setEnviando(false);
    if (error) setAviso(error);
    await recargar();
  }, [mesa, recargar]);

  const enEspera = useMemo(
    () =>
      lineas.filter((l) => !l.sent && l.approval !== "rechazado" && secondsLeft(l.holdUntil) > 0),
    // `ahora` refresca el cálculo cada segundo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lineas, ahora],
  );
  const porConfirmar = useMemo(
    () => lineas.filter((l) => !l.sent && l.approval === "pendiente"),
    [lineas],
  );
  const rechazadas = useMemo(() => lineas.filter((l) => l.approval === "rechazado"), [lineas]);
  const restante = useMemo(
    () => Math.max(0, ...enEspera.map((l) => secondsLeft(l.holdUntil))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enEspera, ahora],
  );
  const totalCarrito = carrito.reduce((s, l) => s + l.item.price * l.qty, 0);
  const totalPedido = lineas
    .filter((l) => l.approval !== "rechazado")
    .reduce((s, l) => s + l.unitPrice * l.qty, 0);
  const unidadesCarrito = carrito.reduce((s, l) => s + l.qty, 0);
  const mesaActual = mesas.find((m) => m.code.toUpperCase() === mesa.toUpperCase()) ?? null;

  return {
    modo,
    activar,
    salir,
    registroAbierto,
    abrirRegistro,
    cerrarRegistro,
    mesaBloqueada,

    conBoton,
    necesitaVisto,
    puedeCambiarMesa,
    cambiarMesa,
    nombre,
    setNombre,
    telefono,
    setTelefono,
    registrado,
    errorRegistro,
    guardarRegistro,
    editarRegistro,
    mesas,
    mesa,
    mesaActual,
    elegirMesa,
    carrito,
    agregar,
    quitar,
    lineas,
    estadoPedido,
    enEspera,
    porConfirmar,
    rechazadas,
    restante,
    totalCarrito,
    totalPedido,
    unidadesCarrito,
    aviso,
    enviando,
    revisando,
    revisar,
    cerrarRevision: () => setRevisando(false),
    mandar,
    cancelar,
    mandarYa,
    minutos: theme.selfservice_minutes,
  };
}

export type AutoservicioState = ReturnType<typeof useAutoservicio>;
