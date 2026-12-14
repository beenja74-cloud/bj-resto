/**
 * Avisos sin repetir.
 *
 * Problema: la app saludaba y avisaba lo mismo una y otra vez (cada vez que se
 * abría una pantalla o se refrescaba). Aquí vive la memoria de "esto ya se
 * mostró", guardada en el navegador:
 *
 * - `shownToday(clave)`: ¿ya se mostró hoy? (se reinicia solo cada día)
 * - `markShownToday(clave)`: deja constancia de que ya se mostró.
 * - `notifyOnce(clave, fn)`: ejecuta el aviso sólo la primera vez del día.
 * - `notifyThrottled(clave, minutos, fn)`: repite como mucho cada X minutos.
 */

const KEY = "orderly-alert-memory";

interface Memory {
  [key: string]: number;
}

/** Día local en formato AAAA-MM-DD (el turno se piensa por día del local). */
export function today(): string {
  const d = new Date();
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function read(): Memory {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Memory) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function write(memory: Memory) {
  if (typeof window === "undefined") return;
  try {
    // Se limpian marcas de más de 3 días para no engordar el navegador.
    const limit = Date.now() - 3 * 24 * 60 * 60 * 1000;
    const clean: Memory = {};
    for (const [k, v] of Object.entries(memory)) if (v > limit) clean[k] = v;
    window.localStorage.setItem(KEY, JSON.stringify(clean));
  } catch {
    /* sin espacio: el aviso se mostrará de nuevo, nada grave */
  }
}

/** ¿La marca `key` ya quedó registrada hoy? */
export function shownToday(key: string): boolean {
  return Boolean(read()[`${key}@${today()}`]);
}

/** Registra que `key` ya se mostró hoy. */
export function markShownToday(key: string) {
  const memory = read();
  memory[`${key}@${today()}`] = Date.now();
  write(memory);
}

/** Ejecuta `fn` sólo la primera vez del día para esa clave. */
export function notifyOnce(key: string, fn: () => void): boolean {
  if (shownToday(key)) return false;
  markShownToday(key);
  fn();
  return true;
}

/** Ejecuta `fn` como mucho una vez cada `minutes` minutos. */
export function notifyThrottled(key: string, minutes: number, fn: () => void): boolean {
  const memory = read();
  const last = memory[`t:${key}`] ?? 0;
  if (Date.now() - last < minutes * 60 * 1000) return false;
  memory[`t:${key}`] = Date.now();
  write(memory);
  fn();
  return true;
}

/** Borra la memoria de avisos (útil al cerrar turno o cambiar de usuario). */
export function resetAlerts() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignorado */
  }
}
