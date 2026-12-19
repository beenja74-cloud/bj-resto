import { StaffEntryShare } from "@/components/pos/StaffEntryShare";
import { anyErrorMessage } from "@/lib/db-errors";
import { useState } from "react";
import { MessageCircle, UserPlus } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { crearGarzonJefe } from "@/lib/saas";
import { sucursalActiva, sucursalSlug } from "@/lib/sucursal";
import { whatsappUrl } from "@/components/soporte/WhatsAppSoporte";
import { toast } from "sonner";
import { sanitizeTransportText, SENSITIVE_INPUT_LIMITS } from "@/lib/input-sanitize";

const input = "w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm";
const button = "rounded-xl border-2 border-ink bg-butter px-3 py-2 text-sm font-semibold";

export function PersonalAdmin() {
  const { session } = useAuth();
  const [nombre, setNombre] = useState("");
  const [pin, setPin] = useState("");
  const [rut, setRut] = useState("");
  const [busy, setBusy] = useState(false);
  const sucursalActual = session?.sucursalSlug ?? sucursalSlug() ?? null;

  if (!sucursalActual) {
    return (
      <p className="text-sm text-ink/60">Selecciona una sucursal antes de administrar garzones.</p>
    );
  }

  const crear = async (): Promise<void> => {
    if (!nombre.trim()) {
      toast.error("Escribe el nombre del garzón");
      return;
    }
    setBusy(true);
    try {
      // El backend valida la sucursal, el rol de jefe y el plan Basic.
      // No confiamos en un contador del navegador para imponer el límite.
      if (!sucursalActual) throw new Error("No pudimos resolver la sucursal activa");
      await crearGarzonJefe({
        sucursalSlug: sucursalActual,
        nombre: sanitizeTransportText(nombre, SENSITIVE_INPUT_LIMITS.name).trim(),
        pin: sanitizeTransportText(pin, SENSITIVE_INPUT_LIMITS.pin),
        rut: sanitizeTransportText(rut, SENSITIVE_INPUT_LIMITS.rut),
      });
      setNombre("");
      setPin("");
      setRut("");
      toast.success("Garzón creado");
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : "No se pudo crear el garzón";
      toast.error(
        mensaje.includes("LIMITE_GARZONES_BASIC")
          ? "Plan Básico permite 2 garzones. Solicita más por soporte."
          : anyErrorMessage(e, "No se pudo crear el garzón"),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="max-w-2xl space-y-3">
      <StaffEntryShare
        slug={sucursalActual}
        nombre={session?.sucursalNombre ?? sucursalActiva()?.nombre ?? sucursalActual}
      />
      <div>
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
          <UserPlus className="size-5" /> Garzones
        </h2>
        <p className="mt-1 text-sm text-ink/60">
          En el plan Básico puedes crear hasta 2 garzones. Para agregar más, solicítalo por soporte.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
        <input
          className={input}
          placeholder="Nombre del garzón"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
        />
        <input
          className={input}
          autoComplete="off"
          placeholder="RUT del garzón"
          maxLength={SENSITIVE_INPUT_LIMITS.rut}
          value={rut}
          onChange={(e) =>
            setRut(sanitizeTransportText(e.target.value, SENSITIVE_INPUT_LIMITS.rut))
          }
        />
        <input
          className={input}
          inputMode="numeric"
          placeholder="PIN (6 a 8 dígitos)"
          maxLength={SENSITIVE_INPUT_LIMITS.pin}
          value={pin}
          onChange={(e) =>
            setPin(sanitizeTransportText(e.target.value, SENSITIVE_INPUT_LIMITS.pin))
          }
        />
        <button className={button} disabled={busy} onClick={() => void crear()}>
          {busy ? "Guardando…" : "Crear garzón"}
        </button>
      </div>
      <a
        className="inline-flex items-center gap-1.5 text-xs font-bold underline"
        href={whatsappUrl("Hola, necesito solicitar más garzones para mi sucursal.")}
        target="_blank"
        rel="noreferrer"
      >
        <MessageCircle className="size-3.5" /> Solicitar más por soporte
      </a>
    </section>
  );
}

export default PersonalAdmin;
