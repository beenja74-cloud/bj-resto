import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { BusyButton } from "@/components/pos/Loaders";
import {
  FUENTES,
  MARCA_DEFECTO,
  PRESETS,
  SECCIONES,
  aplicarMarca,
  contraste,
  fetchMarca,
  fuente,
  guardarCopia,
  guardarMarca,
  marcaGuardada,
  normalizar,
  type FuenteId,
  type FuenteOpcional,
  type Marca,
  type Seccion,
} from "@/lib/marca";
import { SKINS, useSkin } from "@/lib/use-skin";

/* ================================================================
 * Marca del servicio · colores y tipografías de toda la app
 *
 * Lo que se elige aquí se ve en las pantallas del equipo, en la portada de
 * la carta y en la carta pública de cada restaurante.
 * ============================================================== */

const card = "rounded-2xl border-2 border-ink bg-card p-4";
const btnSoft =
  "rounded-xl border-2 border-ink bg-card px-3 py-1.5 text-xs font-semibold hover:-translate-y-px";
const select =
  "mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm outline-none";

const COLORES: {
  campo: keyof Pick<Marca, "acento" | "accion" | "alerta" | "fondo" | "tinta">;
  texto: string;
  ayuda: string;
}[] = [
  { campo: "acento", texto: "Color principal", ayuda: "Encabezados y etiquetas destacadas" },
  { campo: "accion", texto: "Color de acciones", ayuda: "Botones de guardar, cobrar y confirmar" },
  { campo: "alerta", texto: "Color de avisos", ayuda: "Errores y advertencias" },
  { campo: "fondo", texto: "Fondo", ayuda: "Color de fondo de todas las pantallas" },
  { campo: "tinta", texto: "Texto y bordes", ayuda: "Color de las letras y los contornos" },
];

export function MarcaPanel() {
  const [form, setForm] = useState<Marca>(() => marcaGuardada() ?? MARCA_DEFECTO);
  const [guardado, setGuardado] = useState<Marca>(form);
  const [cargando, setCargando] = useState(true);
  const { skin, setSkin, mounted } = useSkin();

  useEffect(() => {
    let vivo = true;
    void fetchMarca().then((m) => {
      if (!vivo) return;
      if (m) {
        setForm(m);
        setGuardado(m);
      }
      setCargando(false);
    });
    return () => {
      vivo = false;
    };
  }, []);

  // Vista previa en vivo: lo que se toca se ve al instante en esta pantalla.
  useEffect(() => {
    aplicarMarca(form, { seccion: "panel" });
  }, [form]);

  // Si se sale sin guardar, vuelve lo que estaba guardado.
  useEffect(
    () => () => {
      aplicarMarca(marcaGuardada() ?? MARCA_DEFECTO, { seccion: "panel" });
    },
    [],
  );

  const sinCambios = JSON.stringify(form) === JSON.stringify(guardado);

  function fijarSeccion(id: Seccion, cual: "titulos" | "texto", valor: FuenteOpcional) {
    setForm({
      ...form,
      secciones: { ...form.secciones, [id]: { ...form.secciones[id], [cual]: valor } },
    });
  }

  async function guardar() {
    const result = await guardarMarca(form);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    setGuardado(form);
    guardarCopia(form);
    toast.success("Marca guardada · se aplica en todos los restaurantes 🎨");
  }

  return (
    <div className="space-y-4">
      <section className={`${card} space-y-1`}>
        <h2 className="font-display text-lg font-semibold">Marca del servicio</h2>
        <p className="text-[11px] text-ink/60">
          Colores, logo y tipografías de todo el sistema: las pantallas del equipo, la portada donde
          el cliente elige restaurante y la carta pública de cada local. El cambio queda guardado y
          se aplica apenas se abre cualquier pantalla.
        </p>
      </section>

      <section className={`${card} space-y-3`}>
        <div>
          <h2 className="font-display text-lg font-semibold">Estilo visual de la carta y la app</h2>
          <p className="text-[11px] text-ink/60">
            Se aplica a todos los restaurantes, tablets y cartas públicas. Puedes cambiarlo sin
            tocar precios ni contenido.
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {SKINS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setSkin(option.value)}
              className={`rounded-xl border-2 px-3 py-2 text-left transition-[transform,box-shadow,background-color] duration-200 hover:-translate-y-0.5 ${mounted && skin === option.value ? "border-ink bg-ink text-canvas shadow-[3px_3px_0_0_var(--color-ink)]" : "border-ink/30 bg-canvas"}`}
            >
              <span className="block text-sm font-bold">{option.label}</span>
              <span className="mt-0.5 block text-[11px] leading-snug opacity-70">
                {option.hint}
              </span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink/60">
          <span>La selección se guarda para supervisar el resultado en todos los locales.</span>
          <Link
            to="/carta-qr"
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border-2 border-ink bg-lime px-2.5 py-1.5 font-bold text-lime-foreground transition-transform hover:-translate-y-px"
          >
            Abrir vista previa carta y QR ↗
          </Link>
        </div>
      </section>

      <section className={`${card} space-y-2`}>
        <p className="font-display font-semibold">Combinaciones listas</p>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => {
            const m = normalizar(p.marca);
            return (
              <button
                key={p.nombre}
                className={btnSoft}
                onClick={() =>
                  setForm({
                    ...form,
                    acento: m.acento,
                    accion: m.accion,
                    alerta: m.alerta,
                    fondo: m.fondo,
                    tinta: m.tinta,
                    fuenteTitulos: m.fuenteTitulos,
                    fuenteTexto: m.fuenteTexto,
                  })
                }
                style={{ background: m.fondo, color: m.tinta }}
              >
                <span
                  className="mr-1 inline-block size-3 rounded-full border-2 border-ink align-middle"
                  style={{ background: m.acento }}
                  aria-hidden
                />
                {p.nombre}
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className={`${card} space-y-4`}>
          <div className="grid gap-3 sm:grid-cols-2">
            {COLORES.map((c) => (
              <label key={c.campo} className="block">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                  {c.texto}
                </span>
                <span className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    value={form[c.campo]}
                    onChange={(e) => setForm({ ...form, [c.campo]: e.target.value })}
                    aria-label={c.texto}
                    className="size-10 shrink-0 cursor-pointer rounded-xl border-2 border-ink bg-canvas"
                  />
                  <input
                    value={form[c.campo]}
                    onChange={(e) => {
                      const v = e.target.value.trim();
                      if (/^#[0-9a-fA-F]{0,6}$/.test(v)) setForm({ ...form, [c.campo]: v });
                    }}
                    className="w-28 rounded-xl border-2 border-ink bg-canvas px-2 py-1.5 text-sm outline-none"
                  />
                </span>
                <span className="text-[11px] text-ink/50">{c.ayuda}</span>
              </label>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                Tipografía de títulos
              </span>
              <select
                className={select}
                value={form.fuenteTitulos}
                onChange={(e) => setForm({ ...form, fuenteTitulos: e.target.value as FuenteId })}
              >
                {FUENTES.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-ink/50">
                Tipografía del texto
              </span>
              <select
                className={select}
                value={form.fuenteTexto}
                onChange={(e) => setForm({ ...form, fuenteTexto: e.target.value as FuenteId })}
              >
                {FUENTES.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nombre}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Logo del servicio */}
          <label className="block">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-ink/50">
              Logo de BJresto (dirección de la imagen)
            </span>
            <span className="mt-1 flex items-center gap-2">
              {form.logoUrl ? (
                <img
                  src={form.logoUrl}
                  alt="Logo del servicio"
                  className="size-10 shrink-0 rounded-xl border-2 border-ink bg-canvas object-contain"
                />
              ) : (
                <span className="grid size-10 shrink-0 place-items-center rounded-xl border-2 border-ink bg-butter font-display text-sm font-bold">
                  BJ
                </span>
              )}
              <input
                value={form.logoUrl}
                onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                placeholder="https://… (o el enlace del archivo subido)"
                className="w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm outline-none"
              />
            </span>
            <button
              type="button"
              onClick={() => setForm({ ...form, logoUrl: "" })}
              disabled={!form.logoUrl}
              className="mt-2 rounded-lg border-2 border-ink bg-coral px-2.5 py-1.5 text-xs font-semibold text-coral-foreground disabled:cursor-not-allowed disabled:opacity-40"
            >
              Borrar logo global
            </button>
            <span className="text-[11px] text-ink/50">
              Se muestra arriba en las pantallas del equipo y en la portada de la carta. Si queda
              vacío se usan las iniciales.
            </span>
          </label>

          {/* Tipografías por zona */}
          <div className="space-y-2 rounded-xl border-2 border-ink/20 p-3">
            <p className="font-display text-sm font-semibold">Tipografía por sección</p>
            <p className="text-[11px] text-ink/50">
              Opcional: si dejas «La general», esa zona usa las tipografías de arriba.
            </p>
            {SECCIONES.map((s) => (
              <div key={s.id} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_1fr_1fr]">
                <div className="self-center">
                  <p className="text-sm font-semibold">{s.nombre}</p>
                  <p className="text-[11px] text-ink/50">{s.ayuda}</p>
                </div>
                <label className="block">
                  <span className="text-[10px] uppercase tracking-wide text-ink/50">Títulos</span>
                  <select
                    className={select}
                    value={form.secciones[s.id].titulos}
                    onChange={(e) =>
                      fijarSeccion(s.id, "titulos", e.target.value as FuenteOpcional)
                    }
                    aria-label={`Tipografía de títulos · ${s.nombre}`}
                  >
                    <option value="">La general</option>
                    {FUENTES.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.nombre}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] uppercase tracking-wide text-ink/50">Texto</span>
                  <select
                    className={select}
                    value={form.secciones[s.id].texto}
                    onChange={(e) => fijarSeccion(s.id, "texto", e.target.value as FuenteOpcional)}
                    aria-label={`Tipografía del texto · ${s.nombre}`}
                  >
                    <option value="">La general</option>
                    {FUENTES.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <BusyButton
              busyLabel="Guardando…"
              disabled={cargando || sinCambios}
              onClick={() => void guardar()}
              className="rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-semibold text-lime-foreground"
            >
              Guardar para todos los restaurantes
            </BusyButton>
            <button className={btnSoft} onClick={() => setForm(guardado)} disabled={sinCambios}>
              Deshacer cambios
            </button>
            <button className={btnSoft} onClick={() => setForm(MARCA_DEFECTO)}>
              Volver al original
            </button>
          </div>
        </section>

        <section className={`${card} space-y-3`}>
          <p className="font-display font-semibold">Vista previa</p>
          <div
            className="space-y-2 rounded-2xl border-2 p-3"
            style={{ background: form.fondo, color: form.tinta, borderColor: form.tinta }}
          >
            <p
              className="text-lg font-semibold"
              style={{ fontFamily: `${fuente(form.fuenteTitulos).css}, sans-serif` }}
            >
              Carta del restaurante
            </p>
            <p
              className="text-sm opacity-80"
              style={{ fontFamily: `${fuente(form.fuenteTexto).css}, sans-serif` }}
            >
              Pide desde tu mesa: platos con foto, precios al día y todo en tiempo real.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <span
                className="rounded-xl border-2 px-3 py-1.5 text-xs font-semibold"
                style={{
                  background: form.acento,
                  color: contraste(form.acento),
                  borderColor: form.tinta,
                }}
              >
                Destacado
              </span>
              <span
                className="rounded-xl border-2 px-3 py-1.5 text-xs font-semibold"
                style={{
                  background: form.accion,
                  color: contraste(form.accion),
                  borderColor: form.tinta,
                }}
              >
                Cobrar
              </span>
              <span
                className="rounded-xl border-2 px-3 py-1.5 text-xs font-semibold"
                style={{
                  background: form.alerta,
                  color: contraste(form.alerta),
                  borderColor: form.tinta,
                }}
              >
                Aviso
              </span>
            </div>
          </div>
          <p className="text-[11px] text-ink/50">
            Los cambios ya se ven en esta pantalla. Se aplican en todos los locales recién cuando
            tocas «Guardar».
          </p>
        </section>
      </div>
    </div>
  );
}
