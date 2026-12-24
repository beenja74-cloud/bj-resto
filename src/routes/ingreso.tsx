import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";
import { chooseEntryLocal, entryDestination, entryUrl } from "@/lib/entry-routing";
import { useEntryHint } from "@/lib/use-entry-hint";
import { Button } from "@/components/ui/button";
import { useOfflineQueue } from "@/components/pos/OfflineBar";
import { hasEmergencyPin } from "@/lib/emergency";
import { irASucursal } from "@/lib/saas";
import { sanitizeTransportText, SENSITIVE_INPUT_LIMITS } from "@/lib/input-sanitize";
import { Store } from "lucide-react";
import { BJRESTO_SAAS_ISOTIPO_SIZE, BJRESTO_SAAS_ISOTIPO_URL } from "@/components/brand-assets";

export const Route = createFileRoute("/ingreso")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Ingreso de turno · BJresto" },
      {
        name: "description",
        content:
          "Pantalla de ingreso del personal al terminal de venta mediante RUT y PIN de turno.",
      },
      { property: "og:title", content: "Ingreso de turno · BJresto" },
      {
        property: "og:description",
        content: "Localiza tu sucursal con tu RUT y abre el turno con tu PIN.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: IngresoPage,
});

const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "OK"];

function IngresoPage() {
  const navigate = useNavigate();
  const hint = useEntryHint();
  const [hintMismatch, setHintMismatch] = useState(false);
  const { locateStaffRut, signInPin, signInEmergency } = useAuth();
  const [etapa, setEtapa] = useState<"rut" | "sucursales" | "pin">("rut");
  const [rut, setRut] = useState("");
  const [sucursalesRut, setSucursalesRut] = useState<Array<{ slug: string; nombre: string }>>([]);
  const [sucursalRut, setSucursalRut] = useState<{ slug: string; nombre: string } | null>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const { online } = useOfflineQueue();
  /**
   * Ingreso de emergencia: sólo aparece sin conexión y si el administrador
   * dejó configurado el PIN maestro en este equipo.
   */
  const [emergency, setEmergency] = useState(false);
  const [person, setPerson] = useState("");
  const [pinMaestro, setPinMaestro] = useState(false);
  useEffect(() => setPinMaestro(hasEmergencyPin()), []);

  const puedeEmergencia = !online && pinMaestro;

  async function resolverRut() {
    if (busy || !rut.trim()) return;
    setBusy(true);
    setPin("");
    setHintMismatch(false);
    try {
      const matches = await locateStaffRut(rut);
      if (!matches.length) {
        throw new Error(
          "No encontramos un trabajador activo con ese RUT. Pide ayuda al administrador.",
        );
      }
      setSucursalesRut(matches);
      const selected = chooseEntryLocal(matches, hint.slug);
      if (selected) {
        setSucursalRut(selected);
        setEtapa("pin");
      } else {
        setHintMismatch(Boolean(hint.slug && !matches.some((item) => item.slug === hint.slug)));
        setEtapa("sucursales");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo localizar el RUT");
    } finally {
      setBusy(false);
    }
  }

  async function submitEmergency() {
    if (!person.trim()) {
      toast.error("Escribe tu nombre para dejarlo registrado");
      return;
    }
    setBusy(true);
    try {
      const session = await signInEmergency(person, pin);
      toast.success(`Turno de emergencia abierto · ${session.name}`);
      await navigate({ to: entryDestination(session), replace: true });
    } catch (e) {
      setPin("");
      toast.error(e instanceof Error ? e.message : "No se pudo ingresar");
    } finally {
      setBusy(false);
    }
  }

  async function submit(value: string) {
    setBusy(true);
    try {
      if (!sucursalRut) throw new Error("Primero identifica tu local con tu RUT");
      const session = await signInPin(
        sanitizeTransportText(rut, SENSITIVE_INPUT_LIMITS.rut),
        sanitizeTransportText(value, SENSITIVE_INPUT_LIMITS.pin),
        sucursalRut.slug,
      );
      const destination = entryDestination(session, hint.returnTo);
      toast.success(`Turno abierto · ${session.name}`);
      // staff_login resuelve el tenant real del empleado. El PIN no debe
      // dejar al garzón atrapado en la sucursal anterior de la tablet.
      if (session.sucursalSlug) {
        irASucursal(
          {
            slug: session.sucursalSlug,
            nombre: session.sucursalNombre ?? session.sucursalSlug,
          },
          entryUrl(destination, session.sucursalSlug),
        );
        return;
      }
      await navigate({ to: destination, replace: true });
    } catch (e) {
      setPin("");
      toast.error(e instanceof Error ? e.message : "No se pudo ingresar");
    } finally {
      setBusy(false);
    }
  }

  function press(k: string) {
    if (busy) return;
    if (k === "C") return setPin("");
    if (k === "OK") return void (emergency ? submitEmergency() : submit(pin));
    if (pin.length >= 8) return;
    setPin((p) => p + k);
  }

  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-6 text-ink">
      <div className="w-full max-w-sm rounded-3xl border-2 border-ink bg-card p-7 shadow-[6px_6px_0_0_var(--color-ink)]">
        <div className="mb-6 text-center">
          <div className="mb-3 flex items-center justify-center gap-2.5">
            <img
              src={BJRESTO_SAAS_ISOTIPO_URL}
              {...BJRESTO_SAAS_ISOTIPO_SIZE}
              decoding="async"
              fetchPriority="high"
              alt=""
              aria-hidden="true"
              className="size-12 shrink-0 object-contain"
            />
            <span className="font-display text-2xl font-bold">BJresto</span>
          </div>
          <h1 className="font-display text-2xl font-semibold">Ingreso de turno</h1>
          <p className="mt-1 text-sm text-ink/60">
            {emergency
              ? "Sin conexión · marca el PIN maestro del equipo"
              : etapa === "rut"
                ? "Ingresa tu RUT para encontrar tu local"
                : etapa === "sucursales"
                  ? "Selecciona tu local y luego ingresa tu PIN"
                  : "PIN obligatorio para abrir tu turno"}
          </p>
        </div>

        {hint.name && etapa === "rut" && (
          <p className="mb-4 flex items-center gap-2 text-sm font-semibold">
            <Store className="size-4 shrink-0" aria-hidden />
            {hint.name}
          </p>
        )}
        {hint.status === "error" && etapa === "rut" && (
          <div role="alert" className="mb-4 space-y-2 text-sm">
            <p>No pudimos confirmar el local del enlace. Busca tus locales con tu RUT.</p>
            <Button variant="outline" onClick={hint.retry}>
              Reintentar
            </Button>
          </div>
        )}

        {emergency && (
          <div className="mb-4 space-y-2">
            <p className="rounded-xl border-2 border-ink bg-butter px-3 py-2 text-[12px] font-semibold">
              Turno temporal y auditado: queda registrado el equipo, la hora y tu nombre. Vuelve a
              ingresar con tu PIN normal cuando regrese la conexión.
            </p>
            <input
              value={person}
              onChange={(e) => setPerson(e.target.value)}
              placeholder="Tu nombre y apellido"
              className="w-full rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm"
            />
          </div>
        )}

        {sucursalRut && !emergency && etapa === "pin" && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border-2 border-ink/15 bg-canvas px-3 py-2 text-xs">
            <Store className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0">
              <span className="block font-semibold">Tu local</span>
              <span className="block truncate text-ink/60">{sucursalRut.nombre}</span>
            </span>
          </div>
        )}

        {!emergency && etapa === "rut" && (
          <div className="space-y-3">
            <label className="block text-sm font-semibold" htmlFor="staff-rut">
              RUT
            </label>
            <input
              id="staff-rut"
              autoComplete="off"
              inputMode="text"
              maxLength={SENSITIVE_INPUT_LIMITS.rut}
              value={rut}
              onChange={(e) =>
                setRut(sanitizeTransportText(e.target.value, SENSITIVE_INPUT_LIMITS.rut))
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") void resolverRut();
              }}
              placeholder="12.345.678-5"
              className="w-full rounded-xl border-2 border-ink bg-canvas px-3 py-3 text-center text-lg"
              disabled={busy}
            />
            <p className="text-center text-xs text-ink/60">
              El RUT sólo encuentra tu local. Tu PIN sigue siendo obligatorio para abrir el turno.
            </p>
            <button
              className="h-12 w-full rounded-xl border-2 border-ink bg-lime font-semibold disabled:opacity-50"
              disabled={busy}
              onClick={() => void resolverRut()}
            >
              {busy ? "Buscando local…" : "Continuar"}
            </button>
          </div>
        )}

        {!emergency && etapa === "sucursales" && (
          <div className="space-y-2">
            {hintMismatch && (
              <p role="alert" className="text-sm text-destructive">
                El enlace corresponde a otro local. Elige uno de tus locales asignados.
              </p>
            )}
            <p className="text-center text-sm font-semibold">Elige tu local:</p>
            {sucursalesRut.map((item) => (
              <button
                key={item.slug}
                className="flex min-h-12 w-full items-center gap-2 rounded-xl border-2 border-ink bg-card px-3 text-left text-sm font-semibold"
                onClick={() => {
                  setSucursalRut(item);
                  setEtapa("pin");
                }}
              >
                <Store className="size-4 shrink-0" aria-hidden /> {item.nombre}
              </button>
            ))}
            <button className="w-full py-2 text-xs underline" onClick={() => setEtapa("rut")}>
              Volver
            </button>
          </div>
        )}

        {(emergency || etapa === "pin") && (
          <>
            <div className="mb-5 flex justify-center gap-2">
              {Array.from({ length: Math.max(6, pin.length) }).map((_, i) => (
                <span
                  key={i}
                  className={`size-4 rounded-full border-2 border-ink ${i < pin.length ? "bg-ink" : "bg-transparent"}`}
                />
              ))}
            </div>
            <div className="grid grid-cols-3 gap-3">
              {keys.map((k) => (
                <button
                  key={k}
                  onClick={() => press(k)}
                  disabled={busy || (!emergency && !sucursalRut)}
                  className={`h-14 rounded-2xl border-2 border-ink font-display text-lg font-semibold disabled:opacity-50 ${
                    k === "OK"
                      ? "bg-lime"
                      : k === "C"
                        ? "bg-coral text-coral-foreground"
                        : "bg-card"
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
            {!emergency && (
              <button
                className="mt-3 w-full py-2 text-xs underline"
                onClick={() => {
                  setPin("");
                  setSucursalRut(null);
                  setEtapa("rut");
                }}
              >
                Cambiar RUT
              </button>
            )}
          </>
        )}

        {puedeEmergencia && (
          <button
            onClick={() => {
              setEmergency((v) => !v);
              setPin("");
            }}
            className="mt-4 w-full rounded-xl border-2 border-dashed border-ink px-3 py-2 text-xs font-semibold"
          >
            {emergency ? "Volver al ingreso normal" : "Ingreso de emergencia (sin conexión)"}
          </button>
        )}

        <p className="mt-6 text-center text-xs text-ink/60">
          ¿Eres administrador?{" "}
          <Link
            to={entryUrl("/auth", hint.slug, hint.returnTo)}
            className="font-semibold underline"
          >
            Entra con tu correo
          </Link>
        </p>
        <p className="mt-3 text-center text-xs">
          <Link
            to={entryUrl("/entrar", hint.slug, hint.returnTo)}
            className="font-semibold underline"
          >
            ← Elegir otro acceso
          </Link>
        </p>
        <p className="mt-3 text-center text-xs">
          <Link to="/presentacion" className="font-semibold underline underline-offset-2">
            ← Ir al inicio
          </Link>
        </p>
      </div>
    </main>
  );
}
