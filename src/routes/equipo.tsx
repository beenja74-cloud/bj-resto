import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Archive,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  CircleDollarSign,
  Link2,
  Crown,
  Gift,
  Globe2,
  Image as ImageIcon,
  KeyRound,
  LayoutGrid,
  List,
  LogIn,
  Palette,
  Pencil,
  Power,
  QrCode,
  RefreshCw,
  ScrollText,
  Search,
  Send,
  ShieldCheck,
  ShieldAlert,
  Store,
  Users,
  Zap,
} from "lucide-react";
import {
  BJRESTO_SAAS_ISOTIPO_SIZE,
  BJRESTO_SAAS_ISOTIPO_URL,
  BJRESTO_SAAS_WORDMARK_SIZE,
  BJRESTO_SAAS_WORDMARK_URL,
} from "@/components/brand-assets";
import { supabase } from "@/integrations/supabase/client";
import { calcularResumen, ResumenSaas } from "@/components/pos/saas/ResumenSaas";

// Paneles SaaS secundarios: chunk propio por pestaña. La pestaña inicial
// ("locales") ya no descarga los 17 paneles (equipo 287 kB -> chunks por tab).
const EquipoSucursal = lazy(() =>
  import("@/components/pos/saas/EquipoSucursal").then((m) => ({ default: m.EquipoSucursal })),
);
const JefesSucursal = lazy(() =>
  import("@/components/pos/saas/JefesSucursal").then((m) => ({ default: m.JefesSucursal })),
);
const RegistrosSaas = lazy(() =>
  import("@/components/pos/saas/RegistrosSaas").then((m) => ({ default: m.RegistrosSaas })),
);
const DemosPanel = lazy(() =>
  import("@/components/pos/saas/DemosPanel").then((m) => ({ default: m.DemosPanel })),
);
const ColaboracionesPanel = lazy(() =>
  import("@/components/pos/saas/ColaboracionesPanel").then((m) => ({
    default: m.ColaboracionesPanel,
  })),
);
const CuentasPanel = lazy(() =>
  import("@/components/pos/saas/CuentasPanel").then((m) => ({ default: m.CuentasPanel })),
);
const PortadaPanel = lazy(() =>
  import("@/components/pos/saas/PortadaPanel").then((m) => ({ default: m.PortadaPanel })),
);
const MarcaPanel = lazy(() =>
  import("@/components/pos/saas/MarcaPanel").then((m) => ({ default: m.MarcaPanel })),
);
const ClientesSaasPanel = lazy(() =>
  import("@/components/pos/saas/ClientesSaasPanel").then((m) => ({
    default: m.ClientesSaasPanel,
  })),
);
const IngresosSaasPanel = lazy(() =>
  import("@/components/pos/saas/IngresosSaasPanel").then((m) => ({
    default: m.IngresosSaasPanel,
  })),
);
const AccesosSucursal = lazy(() =>
  import("@/components/pos/saas/AccesosSucursal").then((m) => ({
    default: m.AccesosSucursal,
  })),
);
const EnlacesSucursal = lazy(() =>
  import("@/components/pos/saas/EnlacesSucursal").then((m) => ({
    default: m.EnlacesSucursal,
  })),
);
const CartaPersonalizacionPanel = lazy(() =>
  import("@/components/pos/saas/CartaPersonalizacionPanel").then((m) => ({
    default: m.CartaPersonalizacionPanel,
  })),
);
const SecurityAlertsPanel = lazy(() =>
  import("@/components/pos/saas/SecurityAlertsPanel").then((m) => ({
    default: m.SecurityAlertsPanel,
  })),
);
const QaAccessViewer = lazy(() =>
  import("@/components/pos/saas/QaAccessViewer").then((m) => ({
    default: m.QaAccessViewer,
  })),
);
const NuevoCliente = lazy(() =>
  import("@/components/pos/saas/NuevoCliente").then((m) => ({ default: m.NuevoCliente })),
);

function PanelFallback() {
  return (
    <div className="rounded-2xl border-2 border-dashed border-ink/30 p-6 text-sm text-ink/60">
      Cargando panel…
    </div>
  );
}
import { CookingLoader, LoadingBar, SyncOverlay, TabSkeleton } from "@/components/pos/Loaders";
import { SkinPicker } from "@/components/pos/SkinPicker";
import { ThemeToggle } from "@/components/pos/ThemeToggle";
import { fetchDemoResumen } from "@/lib/demo";

import {
  activarHoy,
  actualizarSucursal,
  agregarDias,
  archivarRestaurante,
  archivarSucursal,
  guardarPrecioDia,
  renombrarRestaurante,
  renombrarSucursal,
  encenderSucursal,
  irASucursal,
  enviarAlerta,
  fetchPanel,
  miRolPanel,
  rangoRol,
  guardarFuentesSucursal,
  guardarLandingSucursal,
  guardarPortadaLocal,
  type RolPanel,
  type SaasSucursal,
} from "@/lib/saas";
import { FUENTES, fuenteOpcional, type FuenteOpcional } from "@/lib/marca";

export const Route = createFileRoute("/equipo")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  head: () => ({
    meta: [
      { title: "Panel del equipo · BJresto" },
      {
        name: "description",
        content:
          "Vista general del servicio: todos los restaurantes, los que operan hoy, días por vencer y cobros.",
      },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Panel del equipo · BJresto" },
      {
        property: "og:description",
        content: "Control diario de restaurantes y sucursales suscritas.",
      },
      { property: "og:url", content: "https://bjresto.com/equipo" },
      { property: "og:site_name", content: "BJresto" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Panel del equipo · BJresto" },
      {
        name: "twitter:description",
        content: "Control diario de restaurantes y sucursales suscritas.",
      },
    ],
  }),
  component: SaasPanel,
});

const card = "rounded-2xl border-2 border-ink bg-card p-4";
const input = "w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm";
const btn =
  "rounded-xl border-2 border-ink bg-butter px-3 py-2 text-sm font-semibold text-ink shadow-[2px_2px_0_0_var(--color-ink)] transition-colors hover:bg-lime";
const btnSoft =
  "rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold text-ink shadow-[2px_2px_0_0_var(--color-ink)] transition-colors hover:bg-butter disabled:cursor-not-allowed disabled:opacity-60";

function iniciales(texto: string): string {
  return texto
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function estadoDe(s: SaasSucursal): { texto: string; tono: string } {
  if (!s.activa) return { texto: "Suspendida", tono: "bg-coral text-ink" };
  if (!s.dia_pagado) return { texto: "Día sin activar", tono: "bg-butter text-ink" };
  if (s.dias_restantes <= 2) return { texto: "Por vencer", tono: "bg-butter text-ink" };
  return { texto: "Operando hoy", tono: "bg-lime text-ink" };
}

function Tarjeta({
  s,
  puedeEditarLanding,
  onChange,
  onEquipo,
}: {
  s: SaasSucursal;
  puedeEditarLanding: boolean;
  onChange: () => void;
  onEquipo: () => void;
}) {
  const navigate = useNavigate();
  const [dias, setDias] = useState(7);
  const [detalle, setDetalle] = useState(false);
  const [enlaces, setEnlaces] = useState(false);

  const [logo, setLogo] = useState(s.logo_url ?? "");
  const [direccion, setDireccion] = useState(s.direccion ?? "");
  const [comuna, setComuna] = useState(s.comuna ?? "");
  const [fuenteTitulos, setFuenteTitulos] = useState<FuenteOpcional>(
    fuenteOpcional(s.fuente_titulos),
  );
  const [fuenteTexto, setFuenteTexto] = useState<FuenteOpcional>(fuenteOpcional(s.fuente_texto));
  const [nombreResto, setNombreResto] = useState(s.restaurante);
  const [nombreSuc, setNombreSuc] = useState(s.nombre);
  const [precio, setPrecio] = useState(s.precio_dia);
  const [aviso, setAviso] = useState("");
  const [landingTitulo, setLandingTitulo] = useState(s.landing_titulo ?? "");
  const [landingBajada, setLandingBajada] = useState(s.landing_bajada ?? "");
  const [landingInsignia, setLandingInsignia] = useState(s.landing_insignia ?? "");
  const [landingTarjetaTitulo, setLandingTarjetaTitulo] = useState(s.landing_tarjeta_titulo ?? "");
  const [landingTarjetaBajada, setLandingTarjetaBajada] = useState(s.landing_tarjeta_bajada ?? "");
  const [landingFondoUrl, setLandingFondoUrl] = useState(s.landing_fondo_url ?? "");
  const [landingFondoColor, setLandingFondoColor] = useState(s.landing_fondo_color ?? "#fcfbf8");
  const [landingMostrarOtros, setLandingMostrarOtros] = useState(s.landing_mostrar_otros !== false);
  const [busy, setBusy] = useState(false);
  const [entrando, setEntrando] = useState(false);
  const [activaLocal, setActivaLocal] = useState(s.activa);
  const [diaPagadoLocal, setDiaPagadoLocal] = useState(s.dia_pagado);
  const [landingVisibleLocal, setLandingVisibleLocal] = useState(s.portada_visible);

  useEffect(() => {
    setActivaLocal(s.activa);
    setDiaPagadoLocal(s.dia_pagado);
    setLandingVisibleLocal(s.portada_visible);
  }, [s.activa, s.dia_pagado, s.portada_visible]);

  const estado = estadoDe({ ...s, activa: activaLocal, dia_pagado: diaPagadoLocal });

  const accion = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      onChange();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo completar");
    } finally {
      setBusy(false);
    }
  };

  const entrar = () => {
    if (entrando) return;
    setEntrando(true);
    irASucursal({ slug: s.slug, nombre: `${s.restaurante} · ${s.nombre}` }, "/dashboard");
  };

  return (
    <div className={`${card} relative flex flex-col gap-3`}>
      <SyncOverlay active={busy} text="Guardando cambios…" />
      <SyncOverlay active={entrando} text={`Entrando a ${s.restaurante}…`} />
      <button
        onClick={entrar}
        className="flex items-center gap-3 text-left"
        title="Entrar a esta sucursal"
      >
        <span
          className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-2xl border-2 border-ink bg-butter font-display text-lg font-bold"
          style={s.color ? { backgroundColor: s.color } : undefined}
        >
          {s.logo_url ? (
            <img
              src={s.logo_url}
              alt={`Logo de ${s.restaurante}`}
              className="size-full object-cover"
              loading="lazy"
            />
          ) : (
            iniciales(s.restaurante)
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display font-semibold">{s.restaurante}</span>
          <span className="block truncate text-[11px] text-ink/60">{s.nombre}</span>
        </span>
      </button>

      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className={`rounded-lg border-2 border-ink px-2 py-1 font-semibold ${estado.tono}`}>
          {estado.texto}
        </span>
        <span className="text-ink/60">
          {s.dias_restantes > 0 ? `${s.dias_restantes} día(s) por delante` : "Sin días"}
          {` · $${s.precio_dia.toLocaleString("es-CL")} por día`}
        </span>
        <span
          className={`rounded-lg border-2 border-ink px-2 py-1 font-semibold ${activaLocal ? "bg-lime text-ink" : "bg-coral text-ink"}`}
          aria-live="polite"
        >
          {activaLocal ? "Sucursal encendida" : "Sucursal apagada"}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {/* Verde = el día ya está activado; naranja = falta activarlo hoy. */}
        <button
          type="button"
          aria-pressed={diaPagadoLocal}
          aria-label={diaPagadoLocal ? "El día de hoy está activado" : "Activar el día de hoy"}
          className={`rounded-xl border-2 border-ink px-3 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            diaPagadoLocal ? "bg-lime text-ink" : "bg-coral text-ink"
          }`}
          disabled={busy || diaPagadoLocal}
          title={
            diaPagadoLocal ? "Hoy ya está activado" : "Este local todavía no tiene el día activado"
          }
          onClick={() =>
            void accion(async () => {
              await activarHoy(s.id);
              setDiaPagadoLocal(true);
            }, "Activada por hoy")
          }
        >
          <Zap className="mr-1 inline size-3.5" /> {diaPagadoLocal ? "Día activado" : "Activar hoy"}
        </button>
        <button
          type="button"
          aria-pressed={activaLocal}
          aria-label={
            activaLocal
              ? "Sucursal encendida; apagar sucursal"
              : "Sucursal apagada; encender sucursal"
          }
          className={`${btnSoft} ${activaLocal ? "bg-coral" : "bg-lime"}`}
          disabled={busy}
          onClick={() => {
            // Apagar deja al local sin poder trabajar: siempre preguntamos antes.
            if (
              activaLocal &&
              !window.confirm(
                `¿Apagar ${s.restaurante} · ${s.nombre}? El local deja de poder usar el sistema hasta que lo enciendas de nuevo.`,
              )
            )
              return;
            void accion(
              async () => {
                await encenderSucursal(s.id, !activaLocal);
                setActivaLocal(!activaLocal);
              },
              activaLocal ? "Sucursal apagada" : "Sucursal encendida",
            );
          }}
        >
          <Power className="mr-1 inline size-3.5" />{" "}
          {activaLocal ? "Apagar sucursal" : "Encender sucursal"}
        </button>
        <button className={btnSoft} disabled={entrando} onClick={entrar}>
          {entrando ? (
            <span className="mr-1 inline-block size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent align-middle" />
          ) : (
            <LogIn className="mr-1 inline size-3.5" />
          )}
          {entrando ? "Entrando…" : "Entrar"}
        </button>
        <button className={btnSoft} onClick={onEquipo} title="Equipo, jefes y claves de entrada">
          <Users className="mr-1 inline size-3.5" /> Equipo y accesos
        </button>

        <a className={btnSoft} href={`/c/${s.slug}`} target="_blank" rel="noreferrer">
          <QrCode className="mr-1 inline size-3.5" /> Carta
        </a>
        <button
          type="button"
          aria-pressed={landingVisibleLocal}
          className={`rounded-xl border-2 border-ink px-3 py-2 text-sm font-semibold text-ink shadow-[2px_2px_0_0_var(--color-ink)] transition-colors ${landingVisibleLocal ? "bg-lime" : "bg-butter"}`}
          disabled={busy}
          onClick={() => {
            const siguiente = !landingVisibleLocal;
            void accion(
              async () => {
                await guardarPortadaLocal(s.slug, { portada_visible: siguiente });
                setLandingVisibleLocal(siguiente);
              },
              siguiente ? "Landing habilitada" : "Landing deshabilitada",
            );
          }}
          title="Controla si la sucursal aparece en la portada pública y puede abrir su landing"
        >
          <Globe2 className="mr-1 inline size-3.5" aria-hidden />{" "}
          {landingVisibleLocal ? "Landing activa" : "Habilitar landing"}
        </button>
        <a
          className={btnSoft}
          href={`/restaurante/${encodeURIComponent(s.slug)}?preview=1`}
          target="_blank"
          rel="noreferrer"
        >
          <Globe2 className="mr-1 inline size-3.5" /> Previsualizar landing
        </a>
        <button
          type="button"
          className={`${btnSoft} transition-colors ${detalle ? "bg-ink text-canvas" : ""}`}
          onClick={() => setDetalle((v) => !v)}
          aria-expanded={detalle}
          title="Días, logo, dirección y avisos"
        >
          <Pencil className="mr-1 inline size-3.5" />
          {detalle ? "Ocultar detalles" : "Detalles"}
          <ChevronDown
            className={`ml-1 inline size-3.5 transition-transform ${detalle ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
        <button
          type="button"
          className={`${btnSoft} transition-colors ${enlaces ? "bg-ink text-canvas" : ""}`}
          onClick={() => setEnlaces((v) => !v)}
          aria-expanded={enlaces}
          title="Enlaces de cliente, personal y jefe de este local"
        >
          <Link2 className="mr-1 inline size-3.5" />
          {enlaces ? "Ocultar enlaces" : "Enlaces"}
          <ChevronDown
            className={`ml-1 inline size-3.5 transition-transform ${enlaces ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
      </div>

      {detalle && (
        <div className="space-y-2 border-t-2 border-ink/15 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              className={`${input} w-24`}
              value={dias}
              onChange={(e) => setDias(Number(e.target.value))}
            >
              {[1, 7, 15, 30].map((d) => (
                <option key={d} value={d}>
                  {d} días
                </option>
              ))}
            </select>
            <button
              className={btnSoft}
              disabled={busy}
              onClick={() =>
                void accion(
                  () =>
                    agregarDias({
                      sucursalId: s.id,
                      dias,
                      origen: "pago",
                      monto: s.precio_dia * dias,
                    }),
                  "Días pagados registrados",
                )
              }
            >
              Registrar pago
            </button>
            <button
              className={btnSoft}
              disabled={busy}
              onClick={() =>
                void accion(
                  () => agregarDias({ sucursalId: s.id, dias, origen: "regalo" }),
                  "Días de regalo enviados",
                )
              }
            >
              <Gift className="mr-1 inline size-3.5" /> Regalar
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              className={`${input} flex-1`}
              placeholder="Enlace del logo (https://…)"
              value={logo}
              onChange={(e) => setLogo(e.target.value)}
            />
            <button
              className={btnSoft}
              disabled={busy}
              onClick={() =>
                void accion(
                  () => actualizarSucursal(s.id, { logo_url: logo.trim() || null }),
                  "Logo actualizado",
                )
              }
            >
              Guardar logo
            </button>
          </div>

          {/* Letras propias de este restaurante: mandan en su carta pública. */}
          <div className="space-y-1 rounded-xl border-2 border-ink/20 p-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink/50">
              Letras de la carta de este restaurante
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex-1">
                <span className="text-[10px] uppercase tracking-wide text-ink/50">Títulos</span>
                <select
                  className={`${input} w-full`}
                  value={fuenteTitulos}
                  onChange={(e) => setFuenteTitulos(e.target.value as FuenteOpcional)}
                  aria-label="Letra de los títulos de la carta"
                >
                  <option value="">La del servicio</option>
                  {FUENTES.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex-1">
                <span className="text-[10px] uppercase tracking-wide text-ink/50">Texto</span>
                <select
                  className={`${input} w-full`}
                  value={fuenteTexto}
                  onChange={(e) => setFuenteTexto(e.target.value as FuenteOpcional)}
                  aria-label="Letra del texto de la carta"
                >
                  <option value="">La del servicio</option>
                  {FUENTES.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className={`${btnSoft} self-end`}
                disabled={busy}
                onClick={() =>
                  void accion(
                    () => guardarFuentesSucursal(s.id, fuenteTitulos, fuenteTexto),
                    "Letras de la carta guardadas",
                  )
                }
              >
                Guardar letras
              </button>
            </div>
            <p className="text-[11px] text-ink/50">
              Se ven en la carta pública de este local. «La del servicio» usa las de «Colores y
              letras».
            </p>
          </div>

          {puedeEditarLanding && (
            <div className="space-y-2 rounded-xl border-2 border-ink/20 p-3">
              <p className="font-display text-sm font-semibold">Landing del cliente</p>
              <p className="text-[11px] text-ink/60">
                Edita el contenido visible y decide si este local puede navegar hacia otras
                sucursales.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  className={input}
                  placeholder="Insignia superior"
                  value={landingInsignia}
                  maxLength={80}
                  onChange={(e) => setLandingInsignia(e.target.value)}
                />
                <input
                  className={input}
                  placeholder="Título principal"
                  value={landingTitulo}
                  maxLength={180}
                  onChange={(e) => setLandingTitulo(e.target.value)}
                />
                <textarea
                  className={`${input} min-h-20`}
                  placeholder="Descripción principal"
                  value={landingBajada}
                  maxLength={500}
                  onChange={(e) => setLandingBajada(e.target.value)}
                />
                <input
                  className={input}
                  placeholder="Título de la tarjeta"
                  value={landingTarjetaTitulo}
                  maxLength={180}
                  onChange={(e) => setLandingTarjetaTitulo(e.target.value)}
                />
                <textarea
                  className={`${input} min-h-20`}
                  placeholder="Texto de la tarjeta"
                  value={landingTarjetaBajada}
                  maxLength={500}
                  onChange={(e) => setLandingTarjetaBajada(e.target.value)}
                />
                <input
                  className={input}
                  placeholder="Imagen de fondo (https://…)"
                  value={landingFondoUrl}
                  maxLength={2048}
                  onChange={(e) => setLandingFondoUrl(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <label className="flex items-center gap-2">
                  Color de fondo{" "}
                  <input
                    type="color"
                    className="size-9 rounded-lg border-2 border-ink"
                    value={landingFondoColor}
                    onChange={(e) => setLandingFondoColor(e.target.value)}
                  />
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={landingMostrarOtros}
                    onChange={(e) => setLandingMostrarOtros(e.target.checked)}
                  />{" "}
                  Mostrar botones para otras sucursales
                </label>
                <button
                  className={btnSoft}
                  disabled={busy}
                  onClick={() =>
                    void accion(
                      () =>
                        guardarLandingSucursal(s.id, {
                          titulo: landingTitulo.trim(),
                          bajada: landingBajada.trim(),
                          insignia: landingInsignia.trim(),
                          tarjetaTitulo: landingTarjetaTitulo.trim(),
                          tarjetaBajada: landingTarjetaBajada.trim(),
                          fondoUrl: landingFondoUrl.trim(),
                          fondoColor: landingFondoColor,
                          mostrarOtros: landingMostrarOtros,
                        }),
                      "Landing guardada",
                    )
                  }
                >
                  Guardar landing
                </button>
              </div>
            </div>
          )}

          {/* Dirección y comuna: es lo que distingue dos locales que se
              llaman igual en la portada pública /carta. */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              className={`${input} min-w-[10rem] flex-1`}
              placeholder="Dirección (Av. Siempre Viva 742)"
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
            />
            <input
              className={`${input} w-40`}
              placeholder="Comuna"
              value={comuna}
              onChange={(e) => setComuna(e.target.value)}
            />
            <button
              className={btnSoft}
              disabled={busy}
              onClick={() =>
                void accion(
                  () =>
                    actualizarSucursal(s.id, {
                      direccion: direccion.trim() || null,
                      comuna: comuna.trim() || null,
                    }),
                  "Dirección actualizada",
                )
              }
            >
              Guardar dirección
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              className={`${input} flex-1`}
              placeholder="Mensaje para este restaurante"
              value={aviso}
              onChange={(e) => setAviso(e.target.value)}
            />
            <button
              className={btnSoft}
              disabled={busy}
              onClick={() => {
                if (!aviso.trim()) return;
                void accion(
                  () => enviarAlerta({ sucursalId: s.id, titulo: aviso.trim() }),
                  "Aviso enviado",
                ).then(() => setAviso(""));
              }}
            >
              <Send className="mr-1 inline size-3.5" /> Enviar
            </button>
          </div>

          {/* Nombres y precio: lo que antes no se podía corregir después de crear. */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              className={`${input} min-w-[10rem] flex-1`}
              placeholder="Nombre del restaurante"
              value={nombreResto}
              onChange={(e) => setNombreResto(e.target.value)}
              aria-label="Nombre del restaurante"
            />
            <input
              className={`${input} min-w-[8rem] flex-1`}
              placeholder="Nombre de la sucursal"
              value={nombreSuc}
              onChange={(e) => setNombreSuc(e.target.value)}
              aria-label="Nombre de la sucursal"
            />
            <button
              className={btnSoft}
              disabled={busy}
              onClick={() =>
                void accion(async () => {
                  if (nombreResto.trim() && nombreResto.trim() !== s.restaurante)
                    await renombrarRestaurante(s.restaurante_id, nombreResto);
                  if (nombreSuc.trim() && nombreSuc.trim() !== s.nombre)
                    await renombrarSucursal(s.id, nombreSuc);
                }, "Nombres actualizados")
              }
            >
              Guardar nombres
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              className={`${input} w-32`}
              type="number"
              min={0}
              value={precio}
              onChange={(e) => setPrecio(Number(e.target.value) || 0)}
              aria-label="Precio por día"
            />
            <span className="text-[11px] text-ink/60">precio por día</span>
            <button
              className={btnSoft}
              disabled={busy}
              onClick={() =>
                void accion(() => guardarPrecioDia(s.id, precio), "Precio actualizado")
              }
            >
              Guardar precio
            </button>
          </div>

          <Suspense fallback={<PanelFallback />}>
            <CartaPersonalizacionPanel
              sucursalId={s.id}
              sucursal={`${s.restaurante} · ${s.nombre}`}
              diaPagado={s.dia_pagado}
            />
          </Suspense>

          <p className="text-[11px] text-ink/60">
            Cobrado ${s.total_cobrado.toLocaleString("es-CL")} · {s.dias_regalados} días regalados
            {s.ultimo_dia ? ` · activo hasta ${s.ultimo_dia}` : ""}
          </p>

          {/* Baja: se archiva, nunca se borra el historial de ventas ni cobros. */}
          <div className="flex flex-wrap items-center gap-2 border-t-2 border-ink/15 pt-3">
            <button
              className={btnSoft}
              disabled={busy}
              onClick={() => {
                if (
                  !s.archivada &&
                  !window.confirm(
                    `¿Archivar la sucursal ${s.nombre}? Deja de operar y de aparecer en la carta pública; su historial se conserva.`,
                  )
                )
                  return;
                void accion(
                  () => archivarSucursal(s.id, !s.archivada),
                  s.archivada ? "Sucursal restaurada" : "Sucursal archivada",
                );
              }}
            >
              <Archive className="mr-1 inline size-3.5" />
              {s.archivada ? "Restaurar sucursal" : "Archivar sucursal"}
            </button>
            <button
              className={btnSoft}
              disabled={busy}
              onClick={() => {
                if (
                  !s.restaurante_archivado &&
                  !window.confirm(
                    `¿Archivar ${s.restaurante} completo, con todas sus sucursales? Se puede restaurar después.`,
                  )
                )
                  return;
                void accion(
                  () => archivarRestaurante(s.restaurante_id, !s.restaurante_archivado),
                  s.restaurante_archivado ? "Restaurante restaurado" : "Restaurante archivado",
                );
              }}
            >
              <Archive className="mr-1 inline size-3.5" />
              {s.restaurante_archivado ? "Restaurar restaurante" : "Archivar restaurante"}
            </button>
          </div>
        </div>
      )}

      {/* Enlaces listos (carta, personal, cocina, caja y panel del jefe). */}
      {enlaces && (
        <Suspense fallback={<PanelFallback />}>
          <EnlacesSucursal slug={s.slug} nombre={`${s.restaurante} · ${s.nombre}`} />
        </Suspense>
      )}
    </div>
  );
}

/** Lista compacta: una línea por sucursal, para ver muchos locales de una vez. */
function Fila({ s, onChange }: { s: SaasSucursal; onChange: () => void }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [entrando, setEntrando] = useState(false);
  const [editandoNombre, setEditandoNombre] = useState(false);
  const [nombre, setNombre] = useState(s.nombre);
  const [diaPagadoLocal, setDiaPagadoLocal] = useState(s.dia_pagado);

  useEffect(() => {
    setNombre(s.nombre);
    setDiaPagadoLocal(s.dia_pagado);
  }, [s.nombre, s.dia_pagado]);

  const estado = estadoDe({ ...s, dia_pagado: diaPagadoLocal });

  const accion = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      onChange();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo completar");
    } finally {
      setBusy(false);
    }
  };

  const entrar = () => {
    if (entrando) return;
    setEntrando(true);
    irASucursal({ slug: s.slug, nombre: `${s.restaurante} · ${s.nombre}` }, "/dashboard");
  };

  const guardarNombre = () => {
    const limpio = nombre.trim();
    if (!limpio) {
      toast.error("El nombre de la sucursal no puede quedar vacío");
      return;
    }
    if (limpio === s.nombre) {
      setEditandoNombre(false);
      return;
    }
    setBusy(true);
    void renombrarSucursal(s.id, limpio)
      .then(() => {
        toast.success("Nombre de sucursal guardado");
        setEditandoNombre(false);
        onChange();
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar el nombre"))
      .finally(() => setBusy(false));
  };

  return (
    <div className="relative flex flex-wrap items-center gap-2 border-t-2 border-ink/10 px-3 py-2 text-sm first:border-t-0">
      <SyncOverlay active={entrando} text={`Entrando a ${s.restaurante}…`} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{s.restaurante}</span>
        {editandoNombre ? (
          <span className="mt-1 flex max-w-sm items-center gap-1">
            <input
              className={`${input} min-w-0 flex-1 py-1 text-xs`}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") guardarNombre();
                if (e.key === "Escape") {
                  setNombre(s.nombre);
                  setEditandoNombre(false);
                }
              }}
              aria-label={`Nombre de la sucursal ${s.nombre}`}
              autoFocus
            />
            <button
              className="rounded-lg border-2 border-ink bg-lime/50 px-2 py-1 text-[11px] font-semibold disabled:opacity-60"
              onClick={guardarNombre}
              disabled={busy}
            >
              Guardar
            </button>
            <button
              className="rounded-lg border-2 border-ink bg-card px-2 py-1 text-[11px] font-semibold"
              onClick={() => {
                setNombre(s.nombre);
                setEditandoNombre(false);
              }}
              disabled={busy}
            >
              Cancelar
            </button>
          </span>
        ) : (
          <span className="block truncate text-[11px] text-ink/60">{s.nombre}</span>
        )}
      </span>
      <span
        className={`rounded-lg border-2 border-ink px-2 py-0.5 text-[11px] font-semibold ${estado.tono}`}
      >
        {estado.texto}
      </span>
      <span className="w-24 text-right text-[11px] text-ink/60">
        {s.dias_restantes > 0 ? `${s.dias_restantes} día(s)` : "Sin días"}
      </span>
      <span className="w-24 text-right text-[11px] text-ink/60">
        ${s.total_cobrado.toLocaleString("es-CL")}
      </span>
      <button
        type="button"
        aria-pressed={diaPagadoLocal}
        aria-label={diaPagadoLocal ? "El día de hoy está activado" : "Activar el día de hoy"}
        className={`min-h-11 rounded-lg border-2 border-ink px-2 py-1 text-[11px] font-semibold ${
          diaPagadoLocal ? "bg-lime/50" : "bg-coral text-coral-foreground"
        }`}
        disabled={busy || diaPagadoLocal}
        onClick={() =>
          void accion(async () => {
            await activarHoy(s.id);
            setDiaPagadoLocal(true);
          }, "Activada por hoy")
        }
      >
        {diaPagadoLocal ? "Día activado" : "Activar hoy"}
      </button>
      <button
        className="rounded-lg border-2 border-ink bg-card px-2 py-1 text-[11px] font-semibold disabled:opacity-60"
        disabled={entrando}
        onClick={entrar}
      >
        {entrando ? "Entrando…" : "Entrar"}
      </button>
      {!editandoNombre && (
        <button
          className="rounded-lg border-2 border-ink bg-card px-2 py-1 text-[11px] font-semibold disabled:opacity-60"
          disabled={busy || entrando}
          onClick={() => setEditandoNombre(true)}
          title="Cambiar nombre de sucursal"
        >
          <Pencil className="mr-1 inline size-3" /> Renombrar
        </button>
      )}
    </div>
  );
}

type Filtro = "todas" | "operando" | "sindia" | "porvencer" | "suspendidas" | "archivadas";

const FILTROS: { id: Filtro; texto: string }[] = [
  { id: "todas", texto: "Todas" },
  { id: "operando", texto: "Operando" },
  { id: "sindia", texto: "Día sin activar" },
  { id: "porvencer", texto: "Por vencer" },
  { id: "suspendidas", texto: "Suspendidas" },
  { id: "archivadas", texto: "Archivadas" },
];

function cumple(s: SaasSucursal, f: Filtro): boolean {
  // Los locales dados de baja sólo se ven en su propio filtro.
  const dado = s.archivada || s.restaurante_archivado;
  if (f === "archivadas") return dado;
  if (dado) return false;
  if (f === "operando") return s.activa && s.dia_pagado;
  if (f === "sindia") return s.activa && !s.dia_pagado;
  if (f === "porvencer") return s.activa && s.dias_restantes > 0 && s.dias_restantes <= 2;
  if (f === "suspendidas") return !s.activa;
  return true;
}

type Pestana =
  | "locales"
  | "flyers"
  | "demos"
  | "colaboraciones"
  | "portada"
  | "marca"
  | "clientes"
  | "ingresos"
  | "equipo"
  | "cuentas"
  | "qa"
  | "registros"
  | "seguridad";

const PESTANAS: { id: Pestana; texto: string; icono: typeof Store }[] = [
  { id: "locales", texto: "Restaurantes", icono: Store },
  { id: "flyers", texto: "Flyers y eventos", icono: CalendarDays },
  { id: "demos", texto: "Solicitudes demo", icono: ClipboardList },
  { id: "colaboraciones", texto: "Colaboraciones y auditoría", icono: Globe2 },
  { id: "portada", texto: "Portada de la carta", icono: ImageIcon },
  { id: "marca", texto: "Colores y letras", icono: Palette },
  { id: "clientes", texto: "Clientes y métricas", icono: Users },
  { id: "ingresos", texto: "Ingresos SaaS", icono: CircleDollarSign },
  { id: "equipo", texto: "Equipo y accesos", icono: Users },
  { id: "cuentas", texto: "Cuentas del panel", icono: ShieldCheck },
  { id: "qa", texto: "QA de accesos", icono: ShieldCheck },
  { id: "registros", texto: "Registros", icono: ScrollText },
  { id: "seguridad", texto: "Seguridad", icono: ShieldAlert },
];

/**
 * Todo lo que tiene que ver con las personas de UN local, en un solo lugar:
 * se elige la sucursal arriba y debajo aparecen su equipo (con el plan),
 * sus jefes y las claves de entrada que se le entregan al restaurante.
 */
function EquipoYAccesos({
  sucursales,
  rol,
  elegida,
  onElegir,
  onChange,
}: {
  sucursales: SaasSucursal[];
  rol: RolPanel | null;
  elegida: string;
  onElegir: (id: string) => void;
  onChange: () => void;
}) {
  const s = sucursales.find((x) => x.id === elegida) ?? sucursales[0];

  if (!s)
    return (
      <div className={card}>
        <p className="text-sm text-ink/60">
          Todavía no hay sucursales. Crea un restaurante en la pestaña «Restaurantes».
        </p>
      </div>
    );

  return (
    <div className="space-y-3">
      <div className={`${card} flex flex-wrap items-center gap-2`}>
        <label
          className="flex items-center gap-2 text-sm font-semibold"
          htmlFor="saas-equipo-sucursal"
        >
          <Users className="size-4" aria-hidden /> Sucursal
        </label>
        <select
          id="saas-equipo-sucursal"
          className={`${input} max-w-xs`}
          value={s.id}
          onChange={(e) => onElegir(e.target.value)}
        >
          {sucursales.map((x) => (
            <option key={x.id} value={x.id}>
              {x.restaurante} · {x.nombre}
            </option>
          ))}
        </select>
        <span className="text-[11px] text-ink/60">
          Plan {s.plan ?? "full"} · {(s.vistas_plan ?? []).length} vista(s) contratadas
        </span>
      </div>

      <div className={`${card} space-y-1`}>
        <p className="flex items-center gap-2 font-display font-semibold">
          <Users className="size-4" aria-hidden /> Equipo y plan
        </p>
        <Suspense fallback={<PanelFallback />}>
          <EquipoSucursal s={s} onChange={onChange} />
        </Suspense>
      </div>

      <div className={`${card} space-y-1`}>
        <p className="flex items-center gap-2 font-display font-semibold">
          <Crown className="size-4" aria-hidden /> Jefes del local
        </p>
        <Suspense fallback={<PanelFallback />}>
          <JefesSucursal s={s} sucursales={sucursales} onChange={onChange} />
        </Suspense>
      </div>

      <div className={`${card} space-y-1`}>
        <p className="flex items-center gap-2 font-display font-semibold">
          <KeyRound className="size-4" aria-hidden /> Claves de entrada
        </p>
        <Suspense fallback={<PanelFallback />}>
          <AccesosSucursal
            sucursalId={s.id}
            nombre={`${s.restaurante} · ${s.nombre}`}
            puedeEditar={rangoRol(rol) >= 2}
          />
        </Suspense>
      </div>
    </div>
  );
}

function FlyersAgendaPanel({
  sucursales,
  rol,
}: {
  sucursales: SaasSucursal[];
  rol: RolPanel | null;
}) {
  const [sucursalId, setSucursalId] = useState("");
  const [entrando, setEntrando] = useState(false);
  const disponibles = sucursales.filter((s) => !s.archivada && !s.restaurante_archivado);
  const sucursal = disponibles.find((s) => s.id === sucursalId) ?? disponibles[0];

  if (rol !== "superadmin") {
    return (
      <div className={card}>Sólo DevTeam superadmin puede abrir la agenda desde este panel.</div>
    );
  }

  if (!sucursal) {
    return <div className={card}>No hay sucursales activas disponibles para gestionar flyers.</div>;
  }

  return (
    <section className={`${card} relative space-y-4`} aria-labelledby="flyers-agenda-titulo">
      <SyncOverlay active={entrando} text={`Abriendo agenda de ${sucursal.nombre}…`} />
      <div>
        <p className="flex items-center gap-2 font-display text-xl font-bold">
          <CalendarDays className="size-5" aria-hidden />
          <span id="flyers-agenda-titulo">Flyers y eventos de las landings</span>
        </p>
        <p className="mt-1 max-w-2xl text-sm text-ink/65">
          Elige una sucursal para abrir su agenda operativa. Allí puedes cargar la imagen del flyer,
          programar fechas, publicar u ocultar eventos sin duplicar su administración.
        </p>
      </div>
      <label className="block max-w-xl text-sm font-semibold" htmlFor="devteam-flyer-sucursal">
        Sucursal
        <select
          id="devteam-flyer-sucursal"
          className={`${input} mt-1`}
          value={sucursal.id}
          onChange={(event) => setSucursalId(event.target.value)}
          disabled={entrando}
        >
          {disponibles.map((s) => (
            <option key={s.id} value={s.id}>
              {s.restaurante} · {s.nombre}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className={btn}
        disabled={entrando}
        onClick={() => {
          setEntrando(true);
          irASucursal(
            { slug: sucursal.slug, nombre: `${sucursal.restaurante} · ${sucursal.nombre}` },
            "/admin?tab=agenda",
          );
        }}
      >
        {entrando ? "Abriendo agenda…" : "Gestionar flyers de esta sucursal"}
      </button>
      <p className="text-xs text-ink/55">
        Las publicaciones visibles se consultan desde la landing de esa sucursal. No se envía
        correo.
      </p>
    </section>
  );
}

function SaasPanel() {
  const [estado, setEstado] = useState<"cargando" | "anonimo" | "sinpermiso" | "ok">("cargando");
  const [filas, setFilas] = useState<SaasSucursal[]>([]);
  const [rol, setRol] = useState<RolPanel | null>(null);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [vista, setVista] = useState<"tarjetas" | "lista">("tarjetas");
  const [pestana, setPestana] = useState<Pestana>("locales");
  // Sucursal elegida en la pestaña «Equipo y accesos».
  const [sucursalEquipo, setSucursalEquipo] = useState("");
  // Contador visible para que ninguna solicitud quede escondida dentro de la pestaña.
  const [demosPorAtender, setDemosPorAtender] = useState(0);
  // Blindaje: si la lectura falla mostramos el aviso pero dejamos en pantalla
  // lo último que sí se pudo leer, con un botón para volver a intentar.
  const [fallo, setFallo] = useState("");
  const [recargando, setRecargando] = useState(false);
  const [ultima, setUltima] = useState<Date | null>(null);

  const cargar = async (silenciosa = false) => {
    if (!silenciosa) setRecargando(true);
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        setEstado("anonimo");
        return;
      }
      // `saas_mi_rol` es la fuente de verdad del panel y es la misma función
      // que usa el ingreso. Evitamos que una función booleana antigua o ausente
      // bloquee a un superadmin correctamente registrado.
      const rolPanel = await miRolPanel();
      if (!rolPanel) {
        setEstado("sinpermiso");
        return;
      }
      const [panel, resumenDemos] = await Promise.all([fetchPanel(), fetchDemoResumen()]);
      setRol(rolPanel);
      setFilas(panel);
      setDemosPorAtender(resumenDemos.pendientes + resumenDemos.en_preparacion);
      setEstado("ok");
      setFallo("");
      setUltima(new Date());
    } catch (e) {
      if (estado === "ok") setFallo(e instanceof Error ? e.message : "No pudimos actualizar");
      else setEstado("sinpermiso");
    } finally {
      setRecargando(false);
    }
  };

  useEffect(() => {
    void cargar();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") void cargar();
    });
    // Recarga sola cada minuto y al volver a la pestaña del navegador.
    const id = window.setInterval(() => {
      if (!document.hidden) void cargar(true);
    }, 60_000);
    const alVolver = () => {
      if (document.visibilityState === "visible") void cargar(true);
    };
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("online", alVolver);
    return () => {
      data.subscription.unsubscribe();
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("online", alVolver);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Las cifras del servicio ignoran los locales dados de baja.
  const vivas = useMemo(
    () => filas.filter((f) => !f.archivada && !f.restaurante_archivado),
    [filas],
  );
  const cifras = useMemo(() => calcularResumen(vivas), [vivas]);

  const visibles = useMemo(() => {
    const texto = busca.trim().toLowerCase();
    return filas.filter(
      (f) =>
        cumple(f, filtro) &&
        (!texto || `${f.restaurante} ${f.nombre}`.toLowerCase().includes(texto)),
    );
  }, [filas, busca, filtro]);

  const atencion = useMemo(
    () => vivas.filter((f) => f.activa && (!f.dia_pagado || f.dias_restantes <= 2)).slice(0, 6),
    [vivas],
  );

  if (estado === "cargando")
    return (
      <div className="grid min-h-screen bg-canvas">
        <CookingLoader label="Abriendo el panel del equipo" />
      </div>
    );
  if (estado === "anonimo") return <Navigate to="/auth" replace />;
  if (estado === "sinpermiso")
    return (
      <div className="grid min-h-screen place-items-center bg-canvas px-6 text-center text-ink">
        <div className={`${card} max-w-sm space-y-3`}>
          <p className="font-display text-lg font-semibold">Sin acceso al panel</p>
          <p className="text-sm text-ink/60">
            Tu sesión de Supabase está activa, pero tu correo todavía no tiene un rol en el equipo
            del servicio. Ejecuta la migración 103 y vuelve a iniciar sesión.
          </p>
          <button className={btn} onClick={() => void supabase.auth.signOut()}>
            Salir
          </button>
        </div>
      </div>
    );

  return (
    <div className="min-h-screen space-y-4 bg-canvas p-3 text-ink sm:space-y-5 sm:p-8">
      {/* Aviso fino de carga: se ve arriba mientras el panel se actualiza. */}
      <div className="sticky top-0 z-30 -mx-3 overflow-hidden rounded-b-xl sm:-mx-8">
        <LoadingBar active={recargando} />
      </div>

      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:flex sm:flex-wrap sm:items-end">
        <div className="flex min-w-0 items-center gap-3 sm:flex-1">
          <img
            src={BJRESTO_SAAS_ISOTIPO_URL}
            {...BJRESTO_SAAS_ISOTIPO_SIZE}
            decoding="async"
            fetchPriority="high"
            alt=""
            aria-hidden="true"
            className="size-11 shrink-0 rounded-full bg-white object-contain"
          />
          <div className="min-w-0">
            <div className="mb-1 w-fit rounded-md bg-white px-2 py-0.5">
              <img
                src={BJRESTO_SAAS_WORDMARK_URL}
                {...BJRESTO_SAAS_WORDMARK_SIZE}
                decoding="async"
                alt="BJresto"
                className="h-10 w-auto max-w-[12rem] object-contain object-left"
              />
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink/50">
              Vista general del servicio
            </p>
            <h1 className="truncate font-display text-xl font-bold sm:text-2xl">
              Panel del equipo
            </h1>
            <p className="text-xs text-ink/60 sm:text-sm">
              {cifras.operando} de {cifras.sucursales} sucursales operando hoy ·{" "}
              {cifras.restaurantes} restaurante(s)
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <SkinPicker className="size-9 rounded-xl" />
          <ThemeToggle className="size-9 rounded-xl" />
          <button
            className={btnSoft}
            disabled={recargando}
            onClick={() => void cargar()}
            aria-label="Actualizar"
          >
            <RefreshCw className={`inline size-3.5 ${recargando ? "animate-spin" : ""}`} />
            <span className="ml-1 hidden sm:inline">
              {recargando ? "Actualizando…" : "Actualizar"}
            </span>
          </button>
          <button className={btnSoft} onClick={() => void supabase.auth.signOut()}>
            Salir
          </button>
        </div>
        <div className="relative col-span-2 w-full sm:w-auto">
          <Search
            className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-ink/50"
            aria-hidden
          />
          <input
            className={`${input} pl-8 sm:w-56`}
            placeholder="Buscar restaurante…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
      </header>

      {/* En pantallas chicas las pestañas se deslizan de lado en vez de apilarse. */}
      <div className="-mx-3 flex items-center gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPestana(p.id)}
            aria-pressed={pestana === p.id}
            className={`shrink-0 rounded-xl border-2 border-ink px-3 py-1.5 text-xs font-semibold ${
              pestana === p.id ? "bg-ink text-canvas" : "bg-card"
            }`}
          >
            <p.icono className="mr-1 inline size-3.5" aria-hidden /> {p.texto}
            {p.id === "demos" && demosPorAtender > 0 && (
              <span className="ml-1 inline-grid min-w-4 place-items-center rounded-full bg-coral px-1 text-[10px] font-bold text-coral-foreground">
                {demosPorAtender > 99 ? "99+" : demosPorAtender}
              </span>
            )}
          </button>
        ))}
        <span className="hidden flex-1 sm:block" />
        <span className="shrink-0 text-[11px] text-ink/50">
          {ultima ? `Actualizado ${ultima.toLocaleTimeString("es-CL")}` : ""}
        </span>
      </div>

      {fallo && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-ink bg-destructive/20 px-3 py-2 text-sm">
          <AlertTriangle className="size-4" aria-hidden />
          <span className="flex-1">
            No pudimos traer los datos más nuevos ({fallo}). Estás viendo la última información
            cargada.
          </span>
          <button className={btnSoft} disabled={recargando} onClick={() => void cargar()}>
            Reintentar
          </button>
        </div>
      )}

      {pestana === "equipo" && (
        <Suspense fallback={<PanelFallback />}>
          <EquipoYAccesos
            sucursales={filas}
            rol={rol}
            elegida={sucursalEquipo}
            onElegir={setSucursalEquipo}
            onChange={() => void cargar()}
          />
        </Suspense>
      )}
      {pestana === "flyers" && <FlyersAgendaPanel sucursales={filas} rol={rol} />}

      <Suspense fallback={<PanelFallback />}>
        {pestana === "demos" && <DemosPanel onChanged={() => void cargar(true)} />}
        {pestana === "colaboraciones" && <ColaboracionesPanel />}
        {pestana === "portada" && <PortadaPanel />}
        {pestana === "marca" && <MarcaPanel />}
        {pestana === "clientes" && <ClientesSaasPanel />}
        {pestana === "ingresos" && <IngresosSaasPanel />}
        {pestana === "cuentas" && <CuentasPanel rol={rol} sucursales={filas} />}
      </Suspense>
      {pestana === "qa" &&
        (rol === "superadmin" ? (
          <Suspense fallback={<PanelFallback />}>
            <QaAccessViewer sucursales={filas} />
          </Suspense>
        ) : (
          <div className={card}>Sólo el DevTeam superadmin puede consultar el visualizador QA.</div>
        ))}
      {pestana === "registros" && (
        <Suspense fallback={<PanelFallback />}>
          <RegistrosSaas sucursales={filas} />
        </Suspense>
      )}
      {pestana === "seguridad" &&
        (rol === "superadmin" ? (
          <Suspense fallback={<PanelFallback />}>
            <SecurityAlertsPanel />
          </Suspense>
        ) : (
          <div className={card}>
            Sólo el DevTeam superadmin puede consultar alertas de seguridad.
          </div>
        ))}

      {pestana === "locales" && (
        <>
          <ResumenSaas cifras={cifras} />

          {atencion.length > 0 && (
            <section className={`${card} space-y-2`}>
              <p className="font-display font-semibold">Necesitan atención hoy</p>
              <div className="flex flex-wrap gap-2">
                {atencion.map((s) => (
                  <span
                    key={s.id}
                    className="flex items-center gap-2 rounded-xl border-2 border-ink bg-butter/50 px-2 py-1 text-[11px] font-semibold"
                  >
                    {s.restaurante} · {s.nombre}
                    <span className="font-normal text-ink/60">
                      {s.dia_pagado ? `${s.dias_restantes} día(s)` : "hoy sin activar"}
                    </span>
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* En el teléfono los filtros y el botón de vista se deslizan de lado. */}
          <div className="-mx-3 flex items-center gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {FILTROS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFiltro(f.id)}
                className={`shrink-0 rounded-xl border-2 border-ink px-3 py-1.5 text-xs font-semibold ${
                  filtro === f.id ? "bg-ink text-canvas" : "bg-card"
                }`}
              >
                {f.texto}
              </button>
            ))}
            <span className="hidden flex-1 sm:block" />
            <button
              className={`${btnSoft} shrink-0 whitespace-nowrap`}
              onClick={() => setVista((v) => (v === "tarjetas" ? "lista" : "tarjetas"))}
            >
              {vista === "tarjetas" ? (
                <>
                  <List className="mr-1 inline size-3.5" /> Lista compacta
                </>
              ) : (
                <>
                  <LayoutGrid className="mr-1 inline size-3.5" /> Tarjetas
                </>
              )}
            </button>
            <span className="shrink-0">
              <Suspense fallback={<PanelFallback />}>
                <NuevoCliente filas={filas} onDone={() => void cargar()} />
              </Suspense>
            </span>
          </div>

          {/* Esqueletos mientras llegan los datos por primera vez. */}
          {recargando && filas.length === 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" role="status">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className={`${card} space-y-3`}>
                  <div className="flex items-center gap-3">
                    <div className="size-14 shrink-0 animate-pulse rounded-2xl bg-ink/10" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-2/3 animate-pulse rounded bg-ink/10" />
                      <div className="h-3 w-1/3 animate-pulse rounded bg-ink/5" />
                    </div>
                  </div>
                  <div className="h-6 w-40 animate-pulse rounded-lg bg-ink/10" />
                  <div className="flex gap-2">
                    <div className="h-9 w-28 animate-pulse rounded-xl bg-ink/10" />
                    <div className="h-9 w-24 animate-pulse rounded-xl bg-ink/5" />
                    <div className="h-9 w-20 animate-pulse rounded-xl bg-ink/5" />
                  </div>
                </div>
              ))}
              <span className="sr-only">Cargando restaurantes…</span>
            </div>
          ) : vista === "tarjetas" ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visibles.map((s) => (
                <Tarjeta
                  key={s.id}
                  s={s}
                  puedeEditarLanding={rol === "superadmin" || rol === "dueno"}
                  onChange={() => void cargar()}
                  onEquipo={() => {
                    setSucursalEquipo(s.id);
                    setPestana("equipo");
                  }}
                />
              ))}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border-2 border-ink bg-card">
              {visibles.map((s) => (
                <Fila key={s.id} s={s} onChange={() => void cargar()} />
              ))}
            </div>
          )}

          {!recargando && visibles.length === 0 && (
            <p className="text-sm text-ink/60">No hay sucursales que mostrar.</p>
          )}
        </>
      )}
    </div>
  );
}
