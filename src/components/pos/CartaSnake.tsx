import { useCallback, useEffect, useRef, useState } from "react";

/* ================================================================
 * Mini juego retro de la carta pública · «Come todo lo que puedas»
 *
 * Estilo consola de 8 bits: una grilla de celdas, sin librerías, sin
 * imágenes y sin sonido. Todo el estado vive en el navegador del cliente
 * (no toca la base), así la carta sigue siendo liviana.
 * ============================================================== */

const COLS = 14;
const ROWS = 14;
const TICK_MS = 140;
const COMIDAS = ["🍔", "🍟", "🍕", "🌮", "🍰", "☕", "🍬", "🍣"];
const RECORD_KEY = "carta-snake:record";

type Punto = { x: number; y: number };
type Dir = "up" | "down" | "left" | "right";
type Estado = "listo" | "jugando" | "perdio";

const OPUESTO: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };
const PASO: Record<Dir, Punto> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const INICIO: Punto[] = [
  { x: 6, y: 7 },
  { x: 5, y: 7 },
  { x: 4, y: 7 },
];

function comidaLibre(cuerpo: Punto[]): Punto {
  const libres: Punto[] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (!cuerpo.some((c) => c.x === x && c.y === y)) libres.push({ x, y });
    }
  }
  return libres[Math.floor(Math.random() * libres.length)] ?? { x: 0, y: 0 };
}

export function CartaSnake({ titulo }: { titulo?: string }) {
  const [abierto, setAbierto] = useState(false);
  const [cuerpo, setCuerpo] = useState<Punto[]>(INICIO);
  const [comida, setComida] = useState<Punto>({ x: 10, y: 7 });
  const [emoji, setEmoji] = useState(COMIDAS[0]!);
  const [estado, setEstado] = useState<Estado>("listo");
  const [puntos, setPuntos] = useState(0);
  const [record, setRecord] = useState(0);

  // La dirección vive en un ref para que un toque rápido no se pierda entre ticks.
  const dir = useRef<Dir>("right");
  const proxima = useRef<Dir>("right");

  useEffect(() => {
    try {
      setRecord(Number(window.localStorage.getItem(RECORD_KEY) ?? 0) || 0);
    } catch {
      /* almacenamiento bloqueado: se juega sin récord guardado */
    }
  }, []);

  const girar = useCallback((d: Dir) => {
    if (OPUESTO[d] === dir.current) return;
    proxima.current = d;
  }, []);

  const empezar = useCallback(() => {
    dir.current = "right";
    proxima.current = "right";
    setCuerpo(INICIO);
    setComida(comidaLibre(INICIO));
    setEmoji(COMIDAS[Math.floor(Math.random() * COMIDAS.length)]!);
    setPuntos(0);
    setEstado("jugando");
  }, []);

  // Bucle del juego: un solo intervalo mientras se está jugando.
  useEffect(() => {
    if (estado !== "jugando") return;
    const id = setInterval(() => {
      setCuerpo((prev) => {
        dir.current = proxima.current;
        const paso = PASO[dir.current];
        const cabeza = { x: prev[0]!.x + paso.x, y: prev[0]!.y + paso.y };

        const chocaMuro = cabeza.x < 0 || cabeza.y < 0 || cabeza.x >= COLS || cabeza.y >= ROWS;
        const chocaCola = prev.some(
          (c, i) => i < prev.length - 1 && c.x === cabeza.x && c.y === cabeza.y,
        );
        if (chocaMuro || chocaCola) {
          setEstado("perdio");
          setPuntos((p) => {
            setRecord((r) => {
              const nuevo = Math.max(r, p);
              try {
                window.localStorage.setItem(RECORD_KEY, String(nuevo));
              } catch {
                /* sin almacenamiento */
              }
              return nuevo;
            });
            return p;
          });
          return prev;
        }

        const come = cabeza.x === comida.x && cabeza.y === comida.y;
        const siguiente = come ? [cabeza, ...prev] : [cabeza, ...prev.slice(0, -1)];
        if (come) {
          setPuntos((p) => p + 1);
          setComida(comidaLibre(siguiente));
          setEmoji(COMIDAS[Math.floor(Math.random() * COMIDAS.length)]!);
        }
        return siguiente;
      });
    }, TICK_MS);
    return () => clearInterval(id);
  }, [estado, comida.x, comida.y]);

  // Teclado (escritorio). Las flechas no hacen scroll mientras se juega.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const mapa: Record<string, Dir> = {
        ArrowUp: "up",
        ArrowDown: "down",
        ArrowLeft: "left",
        ArrowRight: "right",
        w: "up",
        s: "down",
        a: "left",
        d: "right",
      };
      const d = mapa[e.key];
      if (!d) return;
      if (estado === "jugando") e.preventDefault();
      girar(d);
    }
    window.addEventListener("keydown", onKey, { passive: false });
    return () => window.removeEventListener("keydown", onKey);
  }, [estado, girar]);

  // Deslizar el dedo sobre la pantalla del juego (teléfono).
  const toque = useRef<Punto | null>(null);
  function onTouchStart(e: React.TouchEvent) {
    const t = e.touches[0];
    if (t) toque.current = { x: t.clientX, y: t.clientY };
  }
  function onTouchEnd(e: React.TouchEvent) {
    const ini = toque.current;
    const t = e.changedTouches[0];
    if (!ini || !t) return;
    const dx = t.clientX - ini.x;
    const dy = t.clientY - ini.y;
    if (Math.abs(dx) < 18 && Math.abs(dy) < 18) return;
    girar(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  }

  const cabeza = cuerpo[0]!;
  const celdas = Array.from({ length: COLS * ROWS }, (_, i) => {
    const x = i % COLS;
    const y = Math.floor(i / COLS);
    const esCabeza = cabeza.x === x && cabeza.y === y;
    const esCuerpo = !esCabeza && cuerpo.some((c) => c.x === x && c.y === y);
    const esComida = comida.x === x && comida.y === y;
    return { i, esCabeza, esCuerpo, esComida };
  });

  return (
    <section className="mt-6">
      <div className="rounded-2xl border border-ink/10 bg-card p-4">
        <button
          type="button"
          onClick={() => setAbierto((a) => !a)}
          aria-expanded={abierto}
          className={`flex w-full flex-wrap items-center gap-2 text-left ${abierto ? "mb-3" : ""}`}
        >
          <h2 className="font-display text-sm font-bold uppercase tracking-[0.18em]">
            {titulo || "Come todo lo que puedas 🍽️"}
          </h2>
          <span className="ml-auto rounded-lg bg-canvas px-2 py-0.5 font-mono text-[11px] font-bold">
            {String(puntos).padStart(3, "0")}
          </span>
          <span className="rounded-lg bg-butter/50 px-2 py-0.5 font-mono text-[11px] font-bold">
            REC {String(record).padStart(3, "0")}
          </span>
          <span
            aria-hidden
            className={`text-xs text-ink/50 transition-transform duration-200 ${abierto ? "rotate-180" : ""}`}
          >
            ▼
          </span>
        </button>

        {abierto && (
          <>
            <div
              onTouchStart={onTouchStart}
              onTouchEnd={onTouchEnd}
              className="relative mx-auto w-full max-w-[160px] touch-none select-none rounded-xl bg-canvas p-1"
              style={{ imageRendering: "pixelated" }}
            >
              <div
                className="grid gap-px"
                style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}
              >
                {celdas.map((c) => (
                  <div
                    key={c.i}
                    className={`aspect-square ${
                      c.esCabeza
                        ? "bg-ink"
                        : c.esCuerpo
                          ? "bg-ink/60"
                          : c.esComida
                            ? ""
                            : "bg-ink/[0.04]"
                    }`}
                  >
                    {c.esComida && (
                      <span className="grid size-full place-items-center text-[11px] leading-none">
                        {emoji}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {estado !== "jugando" && (
                <div className="absolute inset-1 grid place-items-center rounded-lg bg-canvas/90 px-4 text-center">
                  <div>
                    <p className="font-display text-sm font-bold">
                      {estado === "perdio" ? "¡QUÉ BANQUETE!" : "COME TODO LO QUE PUEDAS"}
                    </p>
                    <p className="mt-1 text-[11px] text-ink/60">
                      {estado === "perdio"
                        ? `Disfrutaste ${puntos} ${puntos === 1 ? "antojo" : "antojos"}. ¿Vamos por más? 💛`
                        : "Que la espera también te llene 💛 Juega mientras preparamos tu pedido"}
                    </p>
                    <button
                      type="button"
                      onClick={empezar}
                      className="mt-3 rounded-lg bg-lime px-4 py-1.5 font-display text-xs font-bold uppercase tracking-[0.14em] text-lime-foreground"
                    >
                      {estado === "perdio" ? "Repetir el plato" : "Empezar a comer"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-3 flex flex-col items-center gap-1">
              <p className="mt-1 text-[11px] text-ink/45">
                Desliza el dedo sobre la pantalla o usa las flechas del teclado.
              </p>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
