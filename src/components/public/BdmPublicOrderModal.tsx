import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowRight, ShoppingCart, X } from "lucide-react";
import { formatCLP } from "@/lib/pos-data";
import { formatPublicOrderMessage, type PublicOrderCartLine } from "@/lib/public-order-cart";

export type BdmPublicOrderModalLine = Omit<PublicOrderCartLine, "unitPrice" | "available"> & {
  unitPrice: number | null;
  available: boolean;
};

export interface BdmPublicOrderModalProps {
  open: boolean;
  branch: string;
  menuHref: string;
  restaurant?: string;
  whatsapp?: string;
  lines: BdmPublicOrderModalLine[];
  onClose: () => void;
  onIncrease: (line: BdmPublicOrderModalLine) => void;
  onDecrease: (line: BdmPublicOrderModalLine) => void;
}

export function BdmPublicOrderModal({
  open,
  branch,
  menuHref,
  restaurant = "BDM Lounge",
  whatsapp,
  lines,
  onClose,
  onIncrease,
  onDecrease,
}: BdmPublicOrderModalProps) {
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [fulfilment, setFulfilment] = useState<"retiro" | "despacho">("retiro");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [adultConfirmed, setAdultConfirmed] = useState(false);
  const [privacyConfirmed, setPrivacyConfirmed] = useState(false);
  const [status, setStatus] = useState("");
  const [personaAbierta, setPersonaAbierta] = useState(false);
  const [pedidoAbierto, setPedidoAbierto] = useState(true);
  const [consentimientoAbierto, setConsentimientoAbierto] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (open) setStatus("");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const active = document.activeElement;
    returnFocusRef.current = active instanceof HTMLElement ? active : null;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", handleKeyDown);
    dialogRef.current?.querySelector<HTMLElement>(".bdm-public-order-heading h2")?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      returnFocusRef.current?.focus();
    };
  }, [open]);

  const incomplete = lines.some((line) => !line.available || line.unitPrice === null);
  const total = useMemo(
    () => lines.reduce((sum, line) => sum + (line.unitPrice ?? 0) * line.qty, 0),
    [lines],
  );

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (incomplete || lines.length === 0) {
      setPedidoAbierto(true);
      setStatus(
        "Revisa que todos los productos estén disponibles y tengan precio antes de continuar.",
      );
      return;
    }
    if (customerName.trim().length < 2 || !customerPhone.trim()) {
      setPersonaAbierta(true);
      setStatus("Completa tu nombre y teléfono para coordinar el pedido.");
      window.setTimeout(
        () =>
          dialogRef.current
            ?.querySelector<HTMLInputElement>('input[name="customer-name"]')
            ?.focus(),
        0,
      );
      return;
    }
    if (fulfilment === "despacho" && !address.trim()) {
      setStatus("Indica la dirección y comuna para consultar el despacho.");
      dialogRef.current?.querySelector<HTMLInputElement>('input[name="bdm-address"]')?.focus();
      return;
    }
    if (!adultConfirmed || !privacyConfirmed) {
      setConsentimientoAbierto(true);
      setStatus("Confirma que eres mayor de 18 años y acepta la política de privacidad.");
      return;
    }
    const configuredPhone = whatsapp?.match(/(?:phone=|wa\.me\/)(\+?\d+)/i)?.[1] ?? whatsapp ?? "";
    const phone = configuredPhone.replace(/[^\d]/g, "") || "56994136698";
    const message = formatPublicOrderMessage({
      restaurant,
      branch,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      fulfilment,
      address: address.trim(),
      note: note.trim(),
      lines: lines.flatMap((line) =>
        line.unitPrice === null
          ? []
          : [{ name: line.name, qty: line.qty, unitPrice: line.unitPrice }],
      ),
    });
    const popup = window.open(
      `https://wa.me/${phone}?text=${encodeURIComponent(message)}`,
      "_blank",
      "noopener,noreferrer",
    );
    if (popup) onClose();
    else
      setStatus("No pudimos abrir WhatsApp. Revisa si tu navegador bloqueó la ventana emergente.");
  };

  if (!open) return null;

  return (
    <div className="bdm-public-order-overlay" role="presentation" onClick={onClose}>
      <section
        ref={dialogRef}
        className="bdm-public-order-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bdm-public-order-title"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="bdm-public-order-heading">
          <div>
            <p>{restaurant} · Av. Alemania 258</p>
            <h2 id="bdm-public-order-title" tabIndex={-1}>
              Tu pedido
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar carrito"
            className="bdm-public-order-close"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>

        {lines.length === 0 ? (
          <div className="bdm-public-order-empty">
            <p>Todavía no agregas productos.</p>
            <a href={menuHref}>Seguir viendo la carta</a>
          </div>
        ) : (
          <details
            className="bdm-public-order-section"
            open={pedidoAbierto}
            onToggle={(event) => setPedidoAbierto(event.currentTarget.open)}
          >
            <summary>
              <span>
                <strong>Pedido</strong>
                <small>{lines.reduce((sum, line) => sum + line.qty, 0)} productos</small>
              </span>
              <strong>{formatCLP(total)}</strong>
            </summary>
            <ul className="bdm-public-order-lines" aria-label="Productos del pedido">
              {lines.map((line) => (
                <li key={line.productId || line.name}>
                  <div>
                    <strong>{line.name}</strong>
                    <small>
                      {line.available && line.unitPrice !== null
                        ? `${formatCLP(line.unitPrice)} c/u`
                        : "No disponible en la carta actual"}
                    </small>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDecrease(line)}
                    aria-label={`Quitar una unidad de ${line.name}`}
                    className="bdm-public-order-quantity"
                  >
                    −
                  </button>
                  <span aria-label={`${line.qty} unidades`}>{line.qty}</span>
                  {line.available && line.unitPrice !== null ? (
                    <button
                      type="button"
                      onClick={() => onIncrease(line)}
                      aria-label={`Agregar una unidad más de ${line.name}`}
                      className="bdm-public-order-quantity"
                    >
                      +
                    </button>
                  ) : (
                    <span className="bdm-public-order-quantity-placeholder" aria-hidden="true" />
                  )}
                </li>
              ))}
            </ul>
            <div className="bdm-public-order-total" aria-live="polite">
              <span>Total estimado</span>
              <strong>{formatCLP(total)}</strong>
            </div>
          </details>
        )}

        {incomplete && (
          <p className="bdm-public-order-warning" role="alert">
            Hay productos que ya no están disponibles. Quítalos del carrito para continuar.
          </p>
        )}

        <form className="bdm-public-order-form" onSubmit={submit} noValidate>
          <details
            className="bdm-public-order-section bdm-public-order-section--form"
            open={personaAbierta}
            onToggle={(event) => setPersonaAbierta(event.currentTarget.open)}
          >
            <summary>
              <span>
                <strong>Persona</strong>
                <small>{customerName.trim() || "Nombre y contacto"}</small>
              </span>
              <span aria-hidden="true" className="bdm-public-order-chevron" />
            </summary>
            <div className="bdm-public-order-section-content">
              <label>
                Tu nombre *
                <input
                  required
                  minLength={2}
                  maxLength={40}
                  autoComplete="name"
                  name="customer-name"
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  placeholder="Ej.: Camila"
                />
              </label>
              <label>
                Teléfono de contacto *
                <input
                  required
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  maxLength={20}
                  value={customerPhone}
                  onChange={(event) => setCustomerPhone(event.target.value)}
                  placeholder="+56 9 1234 5678"
                />
              </label>
            </div>
          </details>

          <details className="bdm-public-order-section bdm-public-order-section--form" open>
            <summary>
              <span>
                <strong>Entrega</strong>
                <small>
                  {fulfilment === "retiro" ? "Retiro en el local" : "Consultar despacho"}
                </small>
              </span>
              <span aria-hidden="true" className="bdm-public-order-chevron" />
            </summary>
            <div className="bdm-public-order-section-content">
              <fieldset>
                <legend>¿Cómo quieres recibirlo?</legend>
                <label>
                  <input
                    type="radio"
                    name="bdm-order-fulfilment"
                    value="retiro"
                    checked={fulfilment === "retiro"}
                    onChange={() => setFulfilment("retiro")}
                  />
                  Retiro en el local
                </label>
                <label>
                  <input
                    type="radio"
                    name="bdm-order-fulfilment"
                    value="despacho"
                    checked={fulfilment === "despacho"}
                    onChange={() => setFulfilment("despacho")}
                  />
                  Consultar despacho
                </label>
              </fieldset>
              {fulfilment === "despacho" && (
                <label className="bdm-public-order-full-row">
                  Dirección y comuna *
                  <input
                    required
                    name="bdm-address"
                    autoComplete="street-address"
                    value={address}
                    onChange={(event) => setAddress(event.target.value)}
                    placeholder="Calle, número y comuna"
                  />
                  <small>El local confirmará cobertura y disponibilidad de despacho.</small>
                </label>
              )}
              <label className="bdm-public-order-full-row">
                Nota para el local (opcional)
                <textarea
                  rows={2}
                  maxLength={300}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Indicaciones o preferencias"
                />
              </label>
            </div>
          </details>

          <details
            className="bdm-public-order-section bdm-public-order-section--form"
            open={consentimientoAbierto}
            onToggle={(event) => setConsentimientoAbierto(event.currentTarget.open)}
          >
            <summary>
              <span>
                <strong>Consentimiento</strong>
                <small>Edad y privacidad</small>
              </span>
              <span aria-hidden="true" className="bdm-public-order-chevron" />
            </summary>
            <div className="bdm-public-order-section-content">
              <p className="bdm-public-order-privacy">
                <strong>+18:</strong> BDM Lounge es un espacio para mayores de 18 años. El local
                puede solicitar validación de edad.
              </p>
              <label className="bdm-public-order-consent">
                <input
                  type="checkbox"
                  required
                  checked={adultConfirmed}
                  onChange={(event) => setAdultConfirmed(event.target.checked)}
                />
                Confirmo que soy mayor de 18 años.
              </label>
              <label className="bdm-public-order-consent">
                <input
                  type="checkbox"
                  required
                  checked={privacyConfirmed}
                  onChange={(event) => setPrivacyConfirmed(event.target.checked)}
                />
                <span>
                  Acepto el tratamiento de mis datos para gestionar este pedido. Consulta la{" "}
                  <a href="/privacidad" target="_blank" rel="noreferrer">
                    Política de privacidad
                  </a>
                  .
                </span>
              </label>
              <p className="bdm-public-order-privacy">
                Tus datos y el detalle se cargarán en WhatsApp para {restaurant}. El pedido no se
                envía hasta que confirmes el mensaje en WhatsApp.
              </p>
            </div>
          </details>

          <div className="bdm-public-order-actions">
            <a href={menuHref} className="bdm-public-order-continue">
              Seguir viendo la carta
            </a>
            <button
              type="submit"
              disabled={incomplete || lines.length === 0}
              className="bdm-public-order-submit"
            >
              <ShoppingCart aria-hidden className="size-4" /> Abrir WhatsApp y continuar
              <ArrowRight aria-hidden className="size-4" />
            </button>
          </div>
          {status && (
            <p className="bdm-public-order-status" role="status" aria-live="polite">
              {status}
            </p>
          )}
        </form>
      </section>
    </div>
  );
}
