import { useMemo, useState } from "react";
import { toast } from "sonner";

import { crearRestaurante, crearSucursal, type SaasSucursal } from "@/lib/saas";

const card = "rounded-2xl border-2 border-ink bg-card p-4";
const input = "w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm";
const btn = "rounded-xl border-2 border-ink bg-butter px-3 py-2 text-sm font-semibold";
const btnSoft = "rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold";

function comoSlug(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Formulario reutilizable para crear un restaurante o agregar una sucursal. */
export function NuevoCliente({ onDone, filas }: { onDone: () => void; filas: SaasSucursal[] }) {
  const [abierto, setAbierto] = useState(false);
  const [existente, setExistente] = useState("");
  const [nombre, setNombre] = useState("");
  const [sucursal, setSucursal] = useState("Casa matriz");
  const [precio, setPrecio] = useState(5000);
  const [guardando, setGuardando] = useState(false);

  const restaurantes = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const f of filas) {
      if (!mapa.has(f.restaurante_id)) mapa.set(f.restaurante_id, f.restaurante);
    }
    return [...mapa].sort((a, b) => a[1].localeCompare(b[1], "es"));
  }, [filas]);

  const titulo = restaurantes.find(([id]) => id === existente)?.[1] ?? nombre;

  async function crear() {
    const nombreLimpio = nombre.trim();
    const sucursalLimpia = sucursal.trim();
    if ((!existente && !nombreLimpio) || !sucursalLimpia || guardando) return;

    setGuardando(true);
    try {
      const restauranteId = existente || (await crearRestaurante(nombreLimpio)).id;
      await crearSucursal({
        restauranteId,
        nombre: sucursalLimpia,
        slug: comoSlug(`${titulo}-${sucursalLimpia}`),
        precioDia: Math.max(0, precio),
      });
      setNombre("");
      setSucursal("Casa matriz");
      setExistente("");
      toast.success(existente ? "Sucursal agregada" : "Restaurante creado");
      setAbierto(false);
      onDone();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo crear");
    } finally {
      setGuardando(false);
    }
  }

  if (!abierto) {
    return (
      <button className={btnSoft} onClick={() => setAbierto(true)} type="button">
        Nuevo restaurante
      </button>
    );
  }

  return (
    <div className={`${card} space-y-2`}>
      <p className="font-display font-semibold">
        {existente ? "Nueva sucursal" : "Nuevo restaurante"}
      </p>
      <select
        className={input}
        value={existente}
        onChange={(event) => setExistente(event.target.value)}
        aria-label="Restaurante"
        disabled={guardando}
      >
        <option value="">Crear un restaurante nuevo</option>
        {restaurantes.map(([id, texto]) => (
          <option key={id} value={id}>
            Sumar sucursal a {texto}
          </option>
        ))}
      </select>
      <div className="grid gap-2 sm:grid-cols-3">
        {!existente && (
          <input
            className={input}
            placeholder="Nombre del restaurante"
            value={nombre}
            onChange={(event) => setNombre(event.target.value)}
            disabled={guardando}
          />
        )}
        <input
          className={input}
          placeholder="Sucursal"
          value={sucursal}
          onChange={(event) => setSucursal(event.target.value)}
          disabled={guardando}
        />
        <input
          className={input}
          type="number"
          min={0}
          placeholder="Precio por día"
          value={precio}
          onChange={(event) => setPrecio(Number(event.target.value) || 0)}
          disabled={guardando}
        />
      </div>
      <div className="flex gap-2">
        <button className={btn} onClick={() => void crear()} disabled={guardando} type="button">
          {guardando ? "Creando…" : "Crear"}
        </button>
        <button
          className={btnSoft}
          onClick={() => setAbierto(false)}
          disabled={guardando}
          type="button"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
