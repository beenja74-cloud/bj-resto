/**
 * Campo señuelo invisible: una persona nunca lo ve ni lo llena; un bot sí.
 * Usa `isHoneypotFilled(form)` en el envío para cortar y registrar la trampa.
 */
export const HONEYPOT_NAME = "sitio_web";

export function Honeypot() {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
      <label>
        No llenar
        <input type="text" name={HONEYPOT_NAME} tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
    </div>
  );
}

export function isHoneypotFilled(form: HTMLFormElement | null): boolean {
  const el = form?.elements.namedItem(HONEYPOT_NAME);
  return el instanceof HTMLInputElement && el.value.trim() !== "";
}
