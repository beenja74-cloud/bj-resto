import { useMemo, useState } from "react";
import { AlertTriangle, Bell, Check, ChevronDown, PackageX, X } from "lucide-react";
import { useAdministracion } from "@/modules/administracion/store";
import { useCarta } from "@/modules/carta/store";
import {
  closeOperationalNotice,
  saveOperationalNotice,
  setMenuAvailability,
  type OperationalNoticeKind,
  type OperationalStation,
} from "@/lib/operational-notices";

const button = "rounded-lg border-2 border-ink px-3 py-2 text-xs font-bold disabled:opacity-50";

export function OperationalNoticePanel() {
  const operationalNotices = useAdministracion((s) => s.operationalNotices);
  const load = useAdministracion((s) => s.load);
  const menu = useCarta((s) => s.menu);
  const [station, setStation] = useState<OperationalStation>("cocina");
  const [kind, setKind] = useState<OperationalNoticeKind>("cierre");
  const [message, setMessage] = useState("");
  const [closesAt, setClosesAt] = useState("");
  const [itemId, setItemId] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const activeNotices = useMemo(
    () => operationalNotices.filter((n) => n.active),
    [operationalNotices],
  );

  async function save() {
    if (!message.trim()) return;
    setBusy(true);
    const result = await saveOperationalNotice({
      station,
      kind,
      message,
      closesAt: closesAt ? new Date(closesAt).toISOString() : null,
      blockOrders: true,
    });
    setBusy(false);
    if (result.error) window.alert(result.error);
    else {
      setMessage("");
      setClosesAt("");
      await load();
    }
  }

  async function close(id: string) {
    setBusy(true);
    const result = await closeOperationalNotice(id);
    setBusy(false);
    if (result.error) window.alert(result.error);
    else await load();
  }

  async function markUnavailable() {
    if (!itemId) return;
    setBusy(true);
    const result = await setMenuAvailability(itemId, false);
    setBusy(false);
    if (result.error) window.alert(result.error);
    else {
      setItemId("");
      await load();
    }
  }

  return (
    <section
      className="mt-5 rounded-2xl border-2 border-ink bg-butter/30 p-4"
      aria-labelledby="avisos-operativos"
    >
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 text-left"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="flex items-center gap-2">
          <Bell className="size-4" aria-hidden />
          <span id="avisos-operativos" className="font-display font-bold">
            Avisos para garzones
          </span>
          {activeNotices.length > 0 && (
            <span className="rounded-full border border-ink bg-coral/40 px-2 py-0.5 text-[10px] font-bold">
              {activeNotices.length} activos
            </span>
          )}
        </span>
        <ChevronDown
          className={`size-5 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>

      {open && (
        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_auto]">
          <div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs font-semibold">
                Estación
                <select
                  className="mt-1 w-full rounded-lg border-2 border-ink bg-card p-2"
                  value={station}
                  onChange={(e) => setStation(e.target.value as OperationalStation)}
                >
                  <option value="cocina">Cocina</option>
                  <option value="barra">Barra</option>
                </select>
              </label>
              <label className="text-xs font-semibold">
                Tipo
                <select
                  className="mt-1 w-full rounded-lg border-2 border-ink bg-card p-2"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as OperationalNoticeKind)}
                >
                  <option value="cierre">Cierre próximo</option>
                  <option value="sin_insumos">Falta de insumos</option>
                  <option value="aviso">Aviso general</option>
                </select>
              </label>
              <label className="text-xs font-semibold sm:col-span-2">
                Mensaje
                <input
                  className="mt-1 w-full rounded-lg border-2 border-ink bg-card p-2"
                  value={message}
                  onChange={(e) => setMessage(e.target.value.slice(0, 240))}
                  placeholder="Ej. Cocina cierra en 20 minutos"
                />
              </label>
              <label className="text-xs font-semibold">
                Bloquear desde
                <input
                  type="datetime-local"
                  className="mt-1 w-full rounded-lg border-2 border-ink bg-card p-2"
                  value={closesAt}
                  onChange={(e) => setClosesAt(e.target.value)}
                />
                <span className="mt-1 block font-normal text-ink/55">
                  Vacío = bloqueo inmediato.
                </span>
              </label>
              <button
                type="button"
                className={`${button} self-end bg-ink text-canvas`}
                disabled={busy || !message.trim()}
                onClick={() => void save()}
              >
                <Bell className="mr-1 inline size-3.5" aria-hidden /> Publicar aviso
              </button>
            </div>
            {activeNotices.length > 0 && (
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {activeNotices.map((notice) => (
                  <li
                    key={notice.id}
                    className="flex items-start gap-2 rounded-xl border-2 border-ink bg-card p-3 text-xs"
                  >
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-coral" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <strong className="capitalize">{notice.station}</strong> · {notice.message}
                      {notice.closesAt && (
                        <span className="block text-ink/55">
                          Bloquea desde {new Date(notice.closesAt).toLocaleString("es-CL")}
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      className="rounded-md border border-ink p-1"
                      aria-label="Cerrar aviso"
                      disabled={busy}
                      onClick={() => void close(notice.id)}
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="border-t-2 border-ink/15 pt-3 lg:border-l-2 lg:border-t-0 lg:pl-4 lg:pt-0">
            <p className="mb-2 flex items-center gap-2 text-xs font-bold">
              <PackageX className="size-4" aria-hidden /> Producto agotado
            </p>
            <select
              className="w-full rounded-lg border-2 border-ink bg-card p-2 text-xs"
              value={itemId}
              onChange={(e) => setItemId(e.target.value)}
            >
              <option value="">Selecciona producto…</option>
              {menu
                .filter((item) => item.available)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </select>
            <button
              type="button"
              className={`${button} mt-2 w-full bg-coral/40`}
              disabled={busy || !itemId}
              onClick={() => void markUnavailable()}
            >
              <Check className="mr-1 inline size-3.5" aria-hidden /> Marcar agotado
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
