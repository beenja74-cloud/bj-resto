export const HONEYPOT_NAME = "sitio_web";

export function isHoneypotFilled(form: HTMLFormElement | null): boolean {
  const el = form?.elements.namedItem(HONEYPOT_NAME);
  return el instanceof HTMLInputElement && el.value.trim() !== "";
}
