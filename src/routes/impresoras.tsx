import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Bluetooth, Globe, Monitor, Pencil, Plus, Printer, Trash2, Usb, X } from "lucide-react";
import { AppShell } from "@/components/pos/AppShell";
import { BusyButton } from "@/components/pos/Loaders";
import { useAuth } from "@/lib/auth-context";
import { useFinance } from "@/store/finance-store";
import { Button } from "@/components/ui/button";
import { bridgeEndpoint } from "@/lib/network-print";
import { readPrintPairing, savePrintPairing } from "@/lib/print-pairing";
import {
  DOC_KINDS,
  DOC_LABEL,
  DEFAULT_PROFILE,
  TRANSPORT_LABEL,
  bluetoothSupported,
  charsFor,
  connectBluetooth,
  connectUsb,
  printTextDocVia,
  testDoc,
  usbSupported,
  type DocKind,
  type PrinterProfile,
  type Transport,
} from "@/lib/printers";

export const Route = createFileRoute("/impresoras")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Impresoras térmicas · BJresto" },
      {
        name: "description",
        content:
          "Perfiles de impresoras térmicas por red, bluetooth, USB o navegador, con ruteo de boletas, comandas y cortes, prueba de impresión y bitácora de trabajos.",
      },
      { property: "og:title", content: "Impresoras térmicas · BJresto" },
      {
        property: "og:description",
        content:
          "Configura qué impresora imprime cada documento: boletas en caja, comandas en cocina y barra.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ImpresorasPage,
});

const card = "min-w-0 rounded-xl border-2 border-ink bg-card p-3";
const input =
  "w-full rounded-lg border-2 border-ink bg-canvas px-2.5 py-1.5 text-xs font-semibold outline-none";
const chip = "rounded-md border-2 border-ink px-2 py-0.5 text-[10px] font-semibold";
const btn =
  "inline-flex items-center gap-1.5 rounded-lg border-2 border-ink bg-card px-2.5 py-1 text-[11px] font-semibold transition-transform hover:-translate-y-px";

const TRANSPORT_ICON: Record<Transport, typeof Printer> = {
  navegador: Monitor,
  red: Globe,
  bluetooth: Bluetooth,
  usb: Usb,
};

const CODEPAGES = ["CP437", "CP850", "CP858", "WPC1252", "CP860", "CP863"];

type Draft = Omit<PrinterProfile, "id"> & { id?: string };

function toDraft(p: PrinterProfile): Draft {
  const { id, ...rest } = p;
  return { ...rest, id };
}

function ImpresorasPage() {
  const { session } = useAuth();
  const fin = useFinance();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<PrinterProfile | null>(null);
  const [pairing, setPairing] = useState("");

  useEffect(() => {
    setPairing(readPrintPairing());
    void fin.load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save() {
    if (!draft) return;
    if (!draft.name.trim()) {
      toast.error("Ponle un nombre a la impresora");
      return;
    }
    if (draft.roles.length === 0) {
      toast.error("Asígnale al menos un documento");
      return;
    }
    if (draft.transport === "red") {
      try {
        bridgeEndpoint(draft.bridgeUrl);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Revisa el puente local");
        return;
      }
    }
    try {
      await fin.savePrinter(draft);
      setDraft(null);
      toast.success("Impresora guardada");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
    }
  }

  async function probar(p: PrinterProfile) {
    const res = await printTextDocVia(p, testDoc(p));
    void fin.logJob({
      profile: p,
      doc: "prueba",
      status: res.ok ? "ok" : "error",
      detail: res.detail ?? "",
      actorName: session?.name ?? null,
    });
    if (res.ok) toast.success(`Prueba enviada a ${p.name}`);
    else toast.error(`${p.name}: ${res.detail} · se abrió el diálogo del navegador`);
  }

  async function emparejar(kind: "bluetooth" | "usb") {
    if (!draft?.id) {
      toast.message("Guarda la impresora primero y luego empárela.");
      return;
    }
    const profile: PrinterProfile = { ...draft, id: draft.id };
    try {
      if (kind === "bluetooth") {
        const c = await connectBluetooth(profile);
        toast.success(`Bluetooth vinculado: ${c.service.device.name ?? "impresora"}`);
      } else {
        const d = await connectUsb(profile);
        toast.success(`USB vinculado: ${d.productName ?? "impresora"}`);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo emparejar");
    }
  }

  return (
    <AppShell title="Impresoras" view="impresoras">
      <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-balance font-display text-xl font-semibold">Impresoras térmicas</h2>
            <p className="text-xs text-ink/60">
              Cada documento (boleta, comanda, corte) sale por la impresora que tenga ese rol
              asignado.
            </p>
          </div>
          <button
            onClick={() => setDraft({ ...DEFAULT_PROFILE, sort: fin.printers.length })}
            className={`${btn} bg-lime`}
          >
            <Plus className="size-4" /> Nueva impresora
          </button>
        </div>

        {fin.needsMigration && (
          <div className="mb-3 rounded-xl border-2 border-ink bg-butter/50 p-2.5 text-xs font-semibold">
            Falta ejecutar <code>supabase/pos-finanzas.sql</code> en el SQL Editor: los perfiles de
            impresora se guardan ahí.
          </div>
        )}

        <section className="mb-5 space-y-3 border-y border-ink/15 py-4">
          <h3 className="font-display text-base font-semibold">Puente de impresión local</h3>
          <div className="flex flex-wrap items-end gap-2">
            <label className="block min-w-0 flex-1">
              <span className="mb-1 block text-xs font-semibold">
                Clave de vinculación de este equipo
              </span>
              <input
                type="password"
                autoComplete="off"
                className={input}
                value={pairing}
                onChange={(e) => setPairing(e.target.value)}
              />
            </label>
            <Button
              variant="outline"
              onClick={() => {
                try {
                  savePrintPairing(pairing);
                  toast.success(
                    pairing.trim() ? "Equipo vinculado al puente" : "Vinculación eliminada",
                  );
                } catch {
                  toast.error("No se pudo guardar la vinculación en este equipo");
                }
              }}
            >
              Guardar vinculación
            </Button>
            <Button asChild variant="outline">
              <a href="/downloads/local-print-bridge.py" download>
                <Printer aria-hidden />
                Descargar puente
              </a>
            </Button>
            <Button asChild variant="link">
              <a href="/downloads/impresion-local.md" download>
                Requisitos de instalación
              </a>
            </Button>
          </div>
        </section>

        {/* ------------------------------------------- perfiles */}
        {fin.printers.length === 0 ? (
          <div className={`${card} grid place-items-center gap-1.5 py-8 text-center`}>
            <Printer className="size-7 text-ink/40" />
            <p className="font-display text-base font-semibold">Sin impresoras configuradas</p>
            <p className="max-w-sm text-xs text-ink/60">
              Mientras no haya perfiles, todo se imprime con el diálogo del navegador. Agrega tu
              primera impresora térmica para imprimir directo.
            </p>
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {fin.printers.map((p) => {
              const Icon = TRANSPORT_ICON[p.transport];
              return (
                <div key={p.id} className={`${card} flex flex-col gap-2`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="grid size-7 shrink-0 place-items-center rounded-lg border-2 border-ink bg-butter">
                        <Icon className="size-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-display text-[13px] font-semibold">{p.name}</p>
                        <p className="text-[10px] text-ink/50">
                          {TRANSPORT_LABEL[p.transport]}
                          {p.transport === "red" && p.host ? ` · ${p.host}:${p.port}` : ""}
                          {p.transport === "bluetooth" && p.deviceName ? ` · ${p.deviceName}` : ""}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() =>
                        void fin
                          .savePrinter({ id: p.id, active: !p.active })
                          .catch((e) => toast.error(e.message))
                      }
                      className={`${chip} ${p.active ? "bg-lime" : "bg-ink/10 text-ink/50"}`}
                      title={p.active ? "Activa: recibe impresiones" : "Inactiva: se omite"}
                    >
                      {p.active ? "Activa" : "Inactiva"}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {p.roles.map((r) => (
                      <span key={r} className={`${chip} bg-butter/60`}>
                        {DOC_LABEL[r]}
                      </span>
                    ))}
                    {p.roles.length === 0 && (
                      <span className="text-[10px] text-ink/50">Sin documentos asignados</span>
                    )}
                  </div>

                  <p className="text-[10px] text-ink/50">
                    Papel {p.paperWidth} mm · {p.charsLine} caracteres · {p.codepage} · {p.copies}{" "}
                    {p.copies === 1 ? "copia" : "copias"}
                    {p.cut ? " · corte" : ""}
                    {p.openDrawer ? " · abre cajón" : ""}
                    {p.beep ? " · beep" : ""}
                  </p>

                  <div className="mt-auto flex flex-wrap gap-1">
                    <BusyButton
                      onClick={() => probar(p)}
                      busyLabel="Imprimiendo…"
                      className={`${btn} bg-card`}
                    >
                      <Printer className="size-3.5" /> Probar
                    </BusyButton>
                    <button onClick={() => setDraft(toDraft(p))} className={btn}>
                      <Pencil className="size-3.5" /> Editar
                    </button>
                    <button
                      onClick={() => setConfirmDelete(p)}
                      className={`${btn} bg-coral/20 text-red-700`}
                    >
                      <Trash2 className="size-3.5" /> Eliminar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ------------------------------------------- bitácora */}
        <div className={`${card} mt-4`}>
          <h3 className="font-display text-sm font-semibold">Bitácora de impresiones</h3>
          <p className="mb-2 text-[11px] text-ink/50">
            Últimos trabajos enviados; sirve para diagnosticar impresoras que fallan.
          </p>
          {fin.jobs.length === 0 ? (
            <p className="text-sm text-ink/50">Aún no hay impresiones registradas.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-ink text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/50">
                    <th className="py-1.5 pr-3">Hora</th>
                    <th className="py-1.5 pr-3">Documento</th>
                    <th className="py-1.5 pr-3">Impresora</th>
                    <th className="py-1.5 pr-3">Estado</th>
                    <th className="py-1.5 pr-3">Detalle</th>
                    <th className="py-1.5">Operador</th>
                  </tr>
                </thead>
                <tbody>
                  {fin.jobs.map((j) => (
                    <tr key={j.id} className="border-b border-ink/10 align-top">
                      <td className="py-2 pr-3 whitespace-nowrap text-xs text-ink/60">
                        {new Date(j.createdAt).toLocaleString("es-CL", {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="py-2 pr-3 font-semibold capitalize">{j.doc}</td>
                      <td className="py-2 pr-3">{j.profileName ?? "Navegador"}</td>
                      <td className="py-2 pr-3">
                        <span
                          className={`${chip} ${j.status === "ok" ? "bg-lime" : "bg-coral/30 text-red-700"}`}
                        >
                          {j.status === "ok" ? "OK" : "Error"}
                        </span>
                      </td>
                      <td className="max-w-56 truncate py-2 pr-3 text-xs text-ink/60">
                        {j.detail ?? "—"}
                      </td>
                      <td className="py-2 text-xs text-ink/60">{j.actorName ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ------------------------------------------- editor */}
      {draft && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-ink/40 p-3">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-auto rounded-2xl border-2 border-ink bg-card p-4 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold">
                {draft.id ? "Editar impresora" : "Nueva impresora"}
              </h3>
              <button
                onClick={() => setDraft(null)}
                className="grid size-8 place-items-center rounded-lg border-2 border-ink bg-card"
                aria-label="Cerrar"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                  Nombre
                </span>
                <input
                  className={input}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="Caja principal"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                  Conexión
                </span>
                <select
                  className={input}
                  value={draft.transport}
                  onChange={(e) => {
                    const transport = e.target.value as Transport;
                    setDraft({ ...draft, transport });
                    if (transport === "bluetooth" && !bluetoothSupported())
                      toast.message("Este navegador no soporta Web Bluetooth (usa Chrome/Edge).");
                    if (transport === "usb" && !usbSupported())
                      toast.message("Este navegador no soporta WebUSB (usa Chrome/Edge).");
                  }}
                >
                  {(Object.keys(TRANSPORT_LABEL) as Transport[]).map((t) => (
                    <option key={t} value={t}>
                      {TRANSPORT_LABEL[t]}
                    </option>
                  ))}
                </select>
              </label>

              {draft.transport === "red" && (
                <>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                      IP de la impresora
                    </span>
                    <input
                      className={input}
                      value={draft.host ?? ""}
                      onChange={(e) => setDraft({ ...draft, host: e.target.value || null })}
                      placeholder="192.168.1.100"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                      Puerto
                    </span>
                    <input
                      className={input}
                      type="number"
                      value={draft.port}
                      onChange={(e) => setDraft({ ...draft, port: Number(e.target.value) || 9100 })}
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                      Puente HTTPS local
                    </span>
                    <input
                      className={input}
                      value={draft.bridgeUrl ?? ""}
                      onChange={(e) => setDraft({ ...draft, bridgeUrl: e.target.value || null })}
                      placeholder="https://192.168.1.50:9443/print"
                    />
                    <span className="mt-1 block text-[11px] text-ink/50">
                      Requiere certificado confiable y vinculación de este equipo. No uses la
                      dirección del puerto 9100 como puente.
                    </span>
                  </label>
                </>
              )}

              {draft.transport === "bluetooth" && (
                <>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                      Nombre del dispositivo
                    </span>
                    <input
                      className={input}
                      value={draft.deviceName ?? ""}
                      onChange={(e) => setDraft({ ...draft, deviceName: e.target.value || null })}
                      placeholder="Printer-58BT"
                    />
                  </label>
                  <div className="flex items-end">
                    <button onClick={() => void emparejar("bluetooth")} className={btn}>
                      <Bluetooth className="size-3.5" /> Emparejar bluetooth
                    </button>
                  </div>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                      Service UUID
                    </span>
                    <input
                      className={input}
                      value={draft.serviceUuid ?? ""}
                      onChange={(e) => setDraft({ ...draft, serviceUuid: e.target.value || null })}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                      Characteristic UUID
                    </span>
                    <input
                      className={input}
                      value={draft.charUuid ?? ""}
                      onChange={(e) => setDraft({ ...draft, charUuid: e.target.value || null })}
                    />
                  </label>
                </>
              )}

              {draft.transport === "usb" && (
                <div className="flex items-end sm:col-span-2">
                  <button onClick={() => void emparejar("usb")} className={btn}>
                    <Usb className="size-3.5" /> Emparejar USB
                  </button>
                  <p className="ml-3 text-[11px] text-ink/50">
                    Chrome/Edge te pedirán elegir la impresora conectada al equipo.
                  </p>
                </div>
              )}

              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                  Ancho de papel
                </span>
                <select
                  className={input}
                  value={draft.paperWidth}
                  onChange={(e) => {
                    const paperWidth = Number(e.target.value) === 58 ? 58 : 80;
                    setDraft({ ...draft, paperWidth, charsLine: charsFor(paperWidth) });
                  }}
                >
                  <option value={80}>80 mm (48 caracteres)</option>
                  <option value={58}>58 mm (32 caracteres)</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                  Codificación
                </span>
                <select
                  className={input}
                  value={draft.codepage}
                  onChange={(e) => setDraft({ ...draft, codepage: e.target.value })}
                >
                  {CODEPAGES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                  Copias
                </span>
                <input
                  className={input}
                  type="number"
                  min={1}
                  max={5}
                  value={draft.copies}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      copies: Math.min(5, Math.max(1, Number(e.target.value) || 1)),
                    })
                  }
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                  Orden
                </span>
                <input
                  className={input}
                  type="number"
                  value={draft.sort}
                  onChange={(e) => setDraft({ ...draft, sort: Number(e.target.value) || 0 })}
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                  Encabezado del ticket (opcional)
                </span>
                <input
                  className={input}
                  value={draft.header ?? ""}
                  onChange={(e) => setDraft({ ...draft, header: e.target.value || null })}
                  placeholder="Av. Principal 123 · +56 9 1234 5678"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                  Pie del ticket (opcional)
                </span>
                <input
                  className={input}
                  value={draft.footer ?? ""}
                  onChange={(e) => setDraft({ ...draft, footer: e.target.value || null })}
                  placeholder="¡Gracias por tu visita!"
                />
              </label>
            </div>

            {/* roles */}
            <p className="mb-1 mt-4 text-[11px] font-semibold uppercase tracking-wide text-ink/50">
              Documentos que imprime
            </p>
            <div className="flex flex-wrap gap-1.5">
              {DOC_KINDS.map((k: DocKind) => {
                const on = draft.roles.includes(k);
                return (
                  <button
                    key={k}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        roles: on ? draft.roles.filter((r) => r !== k) : [...draft.roles, k],
                      })
                    }
                    className={`${chip} ${on ? "bg-ink text-canvas" : "bg-card"}`}
                  >
                    {DOC_LABEL[k]}
                  </button>
                );
              })}
            </div>

            {/* switches */}
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {(
                [
                  ["cut", "Corte de papel"],
                  ["openDrawer", "Abre cajón"],
                  ["beep", "Beep"],
                  ["autoPrint", "Impresión automática"],
                  ["active", "Activa"],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border-2 border-ink px-2.5 py-2 text-xs font-semibold ${
                    draft[key] ? "bg-lime/40" : "bg-canvas"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="size-4 accent-current"
                    checked={draft[key]}
                    onChange={(e) => setDraft({ ...draft, [key]: e.target.checked })}
                  />
                  {label}
                </label>
              ))}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setDraft(null)} className={btn}>
                Cancelar
              </button>
              <BusyButton onClick={save} busyLabel="Guardando…" className={`${btn} bg-lime`}>
                Guardar impresora
              </BusyButton>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------- confirmar borrado */}
      {confirmDelete && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-ink/40 p-3">
          <div className="w-full max-w-sm rounded-2xl border-2 border-ink bg-card p-5">
            <h3 className="font-display text-base font-semibold">
              ¿Eliminar {confirmDelete.name}?
            </h3>
            <p className="mt-1 text-sm text-ink/60">
              Los documentos que imprimía pasarán a otra impresora activa o al diálogo del
              navegador.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setConfirmDelete(null)} className={btn}>
                Cancelar
              </button>
              <BusyButton
                onClick={async () => {
                  try {
                    await fin.removePrinter(confirmDelete.id);
                    toast.success("Impresora eliminada");
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : "No se pudo eliminar");
                  }
                  setConfirmDelete(null);
                }}
                busyLabel="Eliminando…"
                className={`${btn} bg-coral/30 text-red-700`}
              >
                Eliminar
              </BusyButton>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
