/**
 * Campo señuelo invisible: una persona nunca lo ve ni lo llena; un bot sí.
 * Usa `isHoneypotFilled(form)` en el envío para cortar y registrar la trampa.
 */
import { HONEYPOT_NAME } from "@/lib/honeypot";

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
