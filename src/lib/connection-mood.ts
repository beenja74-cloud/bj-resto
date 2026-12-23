/**
 * Avisos de conexión con buen ánimo.
 *
 * El personal no necesita saber qué falló por dentro: necesita saber que la
 * app sigue en pie, que lo que hace queda guardado y qué esperar. Cada aviso
 * tiene un titular simpático (rota para no aburrir) y una línea clara que
 * dice la verdad: qué pasa y qué hacer. Los rechazos del servidor NO llevan
 * humor: ahí sí hay que mirar.
 */

export type ConnectionMood =
  "ok" | "offline" | "unreachable" | "slow" | "syncing" | "back" | "blocked";

export interface ConnectionMoodInput {
  /** El navegador dice que tiene red. */
  browserOnline: boolean;
  /** La cola confirma que el servidor responde. */
  online: boolean;
  pending: number;
  syncing: boolean;
  blocked: number;
  slow: boolean;
  justSynced: boolean;
}

export interface ConnectionMessage {
  mood: ConnectionMood;
  /** Titular amable (puede rotar). */
  headline: string;
  /** Explicación honesta y accionable. */
  detail: string;
}

const HEADLINES: Record<Exclude<ConnectionMood, "ok" | "blocked">, string[]> = {
  offline: [
    "Buscando el satélite más cercano 🛰️",
    "La antena salió a dar una vuelta por la cuadra",
    "El wifi se fue a buscar un café ☕",
    "Calibrando la antena con la mejor de las ganas",
  ],
  unreachable: [
    "Tocando la puerta del servidor… 🚪",
    "Hay wifi, pero la señal se quedó en la esquina",
    "Mandamos una paloma mensajera al servidor 🕊️",
  ],
  slow: [
    "La antena está dando un internet lento 🐢",
    "La señal viene en bicicleta, pero viene 🚲",
    "Internet a paso de domingo",
  ],
  syncing: ["Subiendo lo pendiente, bandeja en mano 🍽️", "Poniendo todo al día con el servidor"],
  back: ["¡Volvió la señal! Todo al día ✨", "Conexión de vuelta, seguimos volando 🚀"],
};

/** Elige un titular estable por ventana de tiempo (no salta en cada render). */
export function pickHeadline(list: string[], now = Date.now(), everyMs = 12_000): string {
  if (list.length === 0) return "";
  return list[Math.floor(now / everyMs) % list.length]!;
}

function plural(n: number, uno: string, varios: string) {
  return `${n} ${n === 1 ? uno : varios}`;
}

/** Decide qué decir según el estado de la conexión (puro, para pruebas). */
export function connectionMessage(input: ConnectionMoodInput, now = Date.now()): ConnectionMessage {
  const { browserOnline, online, pending, syncing, blocked, slow, justSynced } = input;
  const guardado =
    pending > 0
      ? ` ${plural(pending, "cambio guardado espera", "cambios guardados esperan")} su turno.`
      : "";

  if (blocked > 0) {
    return {
      mood: "blocked",
      headline: `${plural(blocked, "envío necesita", "envíos necesitan")} tu revisión`,
      detail:
        "El servidor no aceptó un cambio guardado. Ábrelo para reintentar o descartarlo; el resto sigue funcionando.",
    };
  }
  if (!browserOnline) {
    return {
      mood: "offline",
      headline: pickHeadline(HEADLINES.offline, now),
      detail: `Este equipo está sin internet. Sigue tomando comandas y cobrando: todo queda guardado y se envía solo al volver la señal.${guardado}`,
    };
  }
  if (!online) {
    return {
      mood: "unreachable",
      headline: pickHeadline(HEADLINES.unreachable, now),
      detail: `El equipo tiene red, pero el servidor no responde todavía. Lo que hagas queda guardado aquí y lo seguimos intentando solos.${guardado}`,
    };
  }
  if (pending > 0) {
    return {
      mood: "syncing",
      headline: pickHeadline(HEADLINES.syncing, now),
      detail: `${syncing ? "Enviando" : "Por enviar:"} ${plural(pending, "cambio guardado", "cambios guardados")}. No hace falta repetir nada.`,
    };
  }
  if (slow) {
    return {
      mood: "slow",
      headline: pickHeadline(HEADLINES.slow, now),
      detail:
        "La conexión responde lento: algunas cosas pueden tardar unos segundos más. No repitas lo que ya hiciste, va en camino.",
    };
  }
  if (justSynced) {
    return {
      mood: "back",
      headline: pickHeadline(HEADLINES.back, now),
      detail: "Todo lo guardado ya llegó al servidor.",
    };
  }
  return { mood: "ok", headline: "", detail: "" };
}
