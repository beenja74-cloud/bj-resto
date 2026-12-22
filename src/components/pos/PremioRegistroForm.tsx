import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Gift } from "lucide-react";

import { BusyButton } from "@/components/pos/Loaders";
import { Field, inputCls } from "@/components/pos/Field";
import { useAuth } from "@/lib/auth-context";
import { reviewHref, useCartaTheme } from "@/lib/carta-theme";
import { useGarzonaje } from "@/modules/garzonaje/store";
import { formatCLP } from "@/lib/pos-data";
import {
  PREMIO_EMOJI,
  PREMIO_LABEL,
  PREMIO_TIPOS,
  registrarPremio,
  type PremioTipo,
} from "@/lib/premios";

/* ================================================================
 * Registrar un premio desde el salón.
 *
 * El garzón anota el cumpleaños, la reseña o la foto que le mostró la
 * mesa y sale el código al instante. Caja y admin lo dejan aprobado.
 * ============================================================== */

const AYUDA: Record<PremioTipo, string> = {
  regalo: "Regalo de la carta entregado a mano.",
  resena: "Anota el nombre que aparece en la reseña de Google.",
  foto: "Anota el usuario de la historia o publicación.",
  recomendacion: "Anota quién recomendó y a quién trajo.",
  cumpleanos: "Anota la fecha del cumpleaños y a nombre de quién.",
};

export function PremioRegistroForm() {
  const { session } = useAuth();
  const theme = useCartaTheme();
  const sections = useGarzonaje((s) => s.sections);
  const tables = useGarzonaje((s) => s.tables);
  const enlaceResena = reviewHref(theme);

  /** Mesas reales del salón agrupadas por sector, con su estado actual. */
  const grupos = [...sections]
    .sort((a, b) => a.sort - b.sort)
    .map((sec) => ({
      sector: sec.name,
      mesas: tables
        .filter((t) => t.sectionId === sec.id)
        .sort((a, b) => a.code.localeCompare(b.code, "es", { numeric: true })),
    }))
    .filter((g) => g.mesas.length > 0);
  const hayMesas = grupos.length > 0;
  const queryClient = useQueryClient();

  const [tipo, setTipo] = useState<PremioTipo>("cumpleanos");
  const [mesa, setMesa] = useState("");
  const [nombre, setNombre] = useState("");
  const [contacto, setContacto] = useState("");
  const [detalle, setDetalle] = useState("");
  const [ultimo, setUltimo] = useState<{
    codigo: string;
    premio: string;
    descuento: number;
    aprobado: boolean;
  } | null>(null);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const { premio, error } = await registrarPremio({
      tipo,
      mesa: mesa.trim(),
      nombre: nombre.trim(),
      contacto: contacto.trim(),
      detalle: detalle.trim(),
      por: session?.name ?? "",
    });
    if (!premio) {
      toast.error(error ?? "No se pudo registrar el premio");
      return;
    }
    setUltimo(premio);
    setMesa("");
    setNombre("");
    setContacto("");
    setDetalle("");
    toast.success(
      premio.aprobado ? "Premio registrado y aprobado" : "Premio registrado · queda pendiente",
    );
    await queryClient.invalidateQueries({ queryKey: ["admin", "cupones"] });
  }

  return (
    <form onSubmit={guardar} className="rounded-2xl border-2 border-ink bg-card p-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg border-2 border-ink bg-butter">
          <Gift className="size-4" />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold">Registrar premio del salón</h2>
          <p className="text-[11px] text-ink/50">{AYUDA[tipo]}</p>
        </div>
      </div>

      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {PREMIO_TIPOS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTipo(t)}
            className={`rounded-xl border-2 border-ink px-3 py-2 text-left text-xs font-semibold transition hover:-translate-y-px ${
              tipo === t ? "bg-ink text-canvas" : "bg-canvas"
            }`}
          >
            <span className="block">
              <span aria-hidden>{PREMIO_EMOJI[t]}</span> {PREMIO_LABEL[t]}
            </span>
            <span
              className={`mt-0.5 block text-[11px] font-normal ${
                tipo === t ? "text-canvas/70" : "text-ink/50"
              }`}
            >
              {AYUDA[t]}
            </span>
          </button>
        ))}
      </div>

      {tipo === "resena" && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border-2 border-ink/20 bg-canvas p-2">
          <span className="text-[11px] font-semibold text-ink/60">
            Enlace de reseña 5 estrellas para mostrarle al cliente
          </span>
          {enlaceResena ? (
            <>
              <a
                href={enlaceResena}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border-2 border-ink bg-card px-2.5 py-1 text-[11px] font-semibold"
              >
                Abrir enlace de reseña ↗
              </a>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard
                    ?.writeText(enlaceResena)
                    .then(() => toast.success("Enlace copiado"))
                    .catch(() => toast.error("No se pudo copiar"));
                }}
                className="rounded-xl border-2 border-ink bg-canvas px-2.5 py-1 text-[11px] font-semibold"
              >
                Copiar
              </button>
            </>
          ) : (
            <span className="text-[11px] text-ink/45">
              Configúralo en Carta y QR → «Reseña en Google ⭐».
            </span>
          )}
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="Mesa">
          {hayMesas ? (
            <select value={mesa} onChange={(e) => setMesa(e.target.value)} className={inputCls}>
              <option value="">Elige la mesa…</option>
              {grupos.map((g) => (
                <optgroup key={g.sector} label={g.sector}>
                  {g.mesas.map((t) => (
                    <option key={t.id} value={t.code}>
                      {t.code} · {t.status === "libre" ? "libre" : "ocupada"}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          ) : (
            <input
              value={mesa}
              onChange={(e) => setMesa(e.target.value)}
              placeholder="Ej: 4"
              className={inputCls}
            />
          )}
        </Field>
        <Field label="Nombre del cliente">
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej: Camila"
            className={inputCls}
          />
        </Field>
        <Field label="Teléfono o correo (opcional)">
          <input
            value={contacto}
            onChange={(e) => setContacto(e.target.value)}
            placeholder="Para avisarle del premio"
            className={inputCls}
          />
        </Field>
        <Field label="Detalle">
          <input
            value={detalle}
            onChange={(e) => setDetalle(e.target.value)}
            placeholder={tipo === "cumpleanos" ? "Cumple 12 de marzo" : "Nota breve"}
            className={inputCls}
          />
        </Field>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <BusyButton
          type="submit"
          busyLabel="Registrando…"
          className="rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-bold text-lime-foreground transition hover:-translate-y-px"
        >
          Registrar premio
        </BusyButton>
        {ultimo && (
          <p className="flex flex-wrap items-center gap-2 text-[11px] text-ink/60">
            <span className="rounded-lg border-2 border-ink bg-canvas px-2 py-1 font-mono text-sm font-bold tracking-[0.16em]">
              {ultimo.codigo}
            </span>
            {ultimo.premio || "Premio"}
            {ultimo.descuento > 0 ? ` · −${formatCLP(ultimo.descuento)}` : ""} ·{" "}
            {ultimo.aprobado ? "aprobado" : "pendiente de aprobación"}
          </p>
        )}
      </div>
    </form>
  );
}
