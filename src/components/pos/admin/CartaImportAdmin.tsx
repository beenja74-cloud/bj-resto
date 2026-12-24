import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Download, FileJson, Trash2, Upload } from "lucide-react";

import { BusyButton } from "@/components/pos/Loaders";
import { createCartaService } from "@/lib/services/carta-service";
import { getTenantContext } from "@/lib/tenant/context";
import { useCarta } from "@/modules/carta/store";

const EJEMPLO = `{
  "categories": [
    {
      "name": "Entradas",
      "sort": 1,
      "items": [
        {
          "name": "Empanada de queso",
          "price": 3500,
          "station": "cocina",
          "available": true,
          "description": "Masa casera, queso mantecoso",
          "variants": [{ "name": "Doble queso", "price": 4500 }]
        }
      ]
    },
    {
      "name": "Bebidas",
      "sort": 2,
      "items": [{ "name": "Limonada", "price": 2500, "station": "barra" }]
    }
  ]
}`;

function mensajeError(msg: string): string {
  if (/carta_import|carta_wipe|carta_export|schema cache|does not exist/i.test(msg)) {
    return "Falta aplicar la migración canónica de importación de carta en supabase/migrations.";
  }
  if (/PERMISO_DENEGADO/i.test(msg)) {
    return "Tu perfil no puede editar la carta (se necesita la vista «menu»).";
  }
  return msg;
}

/**
 * Importar / exportar / vaciar la carta completa con un archivo JSON.
 * Todo pasa por las funciones `carta_import`, `carta_export` y `carta_wipe`
 * de la base (archivo 27), que validan el turno antes de tocar nada.
 */
export function CartaImportAdmin() {
  const { menu, categories, load } = useCarta();
  const [texto, setTexto] = useState("");
  const [modo, setModo] = useState<"reemplazar" | "agregar">("reemplazar");
  const [confirmar, setConfirmar] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const resumen = useMemo(() => {
    const t = texto.trim();
    if (!t) return null;
    try {
      const data = JSON.parse(t) as {
        categories?: { name?: string; items?: unknown[] }[];
        items?: unknown[];
      };
      const cats = Array.isArray(data.categories) ? data.categories : [];
      const sueltos = Array.isArray(data.items) ? data.items.length : 0;
      const productos =
        cats.reduce((n, c) => n + (Array.isArray(c.items) ? c.items.length : 0), 0) + sueltos;
      return { ok: true as const, cats: cats.length, productos };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : "JSON inválido" };
    }
  }, [texto]);

  async function leerArchivo(file: File) {
    setTexto(await file.text());
    toast.success(`Archivo cargado: ${file.name}`);
  }

  function descargar() {
    const payload = {
      version: 1,
      exported_at: new Date().toISOString(),
      categories: [...categories]
        .sort((a, b) => a.sort - b.sort)
        .map((c) => ({
          name: c.name,
          sort: c.sort,
          items: menu
            .filter((m) => m.categoryId === c.id)
            .map((m) => ({
              name: m.name,
              price: m.price,
              station: m.station,
              available: m.available,
              description: m.description,
              details: m.details,
              image_url: m.imageUrl,
              badge: m.badge,
              variants: m.variants,
              modifiers: m.modifiers,
            })),
        })),
      items: menu
        .filter((m) => !m.categoryId)
        .map((m) => ({ name: m.name, price: m.price, station: m.station, available: m.available })),
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `carta-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importar() {
    let payload: unknown;
    try {
      payload = JSON.parse(texto);
    } catch {
      toast.error("El JSON tiene un error de formato");
      return;
    }
    let res: { data: unknown; error: { message: string } | null };
    try {
      res = await createCartaService(getTenantContext()).importarCarta(
        payload,
        modo === "reemplazar",
      );
    } catch (e) {
      toast.error(mensajeError(e instanceof Error ? e.message : String(e)));
      return;
    }
    const { data, error } = res;
    if (error) {
      toast.error(mensajeError(error.message));
      return;
    }
    const r = (data ?? {}) as Record<string, number>;
    await load();
    toast.success(
      `Carta importada: ${r["productos_creados"] ?? 0} productos nuevos, ` +
        `${r["productos_actualizados"] ?? 0} actualizados, ` +
        `${r["categorias_creadas"] ?? r["categories_creadas"] ?? 0} categorías.`,
    );
  }

  async function vaciar() {
    let res: { data: unknown; error: { message: string } | null };
    try {
      res = await createCartaService(getTenantContext()).vaciarCarta();
    } catch (e) {
      toast.error(mensajeError(e instanceof Error ? e.message : String(e)));
      return;
    }
    const { data, error } = res;
    if (error) {
      toast.error(mensajeError(error.message));
      return;
    }
    const r = (data ?? {}) as Record<string, number>;
    setConfirmar("");
    await load();
    toast.success(
      `Carta vaciada: ${r["items"] ?? 0} productos y ${r["categories"] ?? 0} categorías.`,
    );
  }

  return (
    <div className="max-w-3xl space-y-4">
      <div className="rounded-2xl border-2 border-ink bg-card p-4">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
          <FileJson className="size-5" /> Importar carta desde JSON
        </h2>
        <p className="mt-1 text-sm text-ink/70">
          Pega el JSON o sube un archivo con las categorías y sus productos. Es la forma rápida de
          cargar la carta completa sin escribir producto por producto.
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void leerArchivo(f);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold"
          >
            <Upload className="size-4" /> Subir archivo .json
          </button>
          <button
            type="button"
            onClick={descargar}
            className="inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold"
          >
            <Download className="size-4" /> Descargar carta actual
          </button>
          <button
            type="button"
            onClick={() => setTexto(EJEMPLO)}
            className="rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold"
          >
            Ver ejemplo
          </button>
        </div>

        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          spellCheck={false}
          rows={14}
          placeholder={EJEMPLO}
          className="mt-3 w-full rounded-xl border-2 border-ink bg-canvas p-3 font-mono text-xs"
        />

        {resumen ? (
          resumen.ok ? (
            <p className="mt-2 text-sm font-semibold">
              Listo para importar: {resumen.cats} categorías · {resumen.productos} productos.
            </p>
          ) : (
            <p className="mt-2 text-sm font-semibold text-red-600">
              JSON inválido: {resumen.error}
            </p>
          )
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {(["reemplazar", "agregar"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModo(m)}
              className={`rounded-xl border-2 border-ink px-3 py-1.5 text-xs font-semibold ${
                modo === m ? "bg-ink text-canvas" : "bg-card"
              }`}
            >
              {m === "reemplazar" ? "Reemplazar toda la carta" : "Agregar a la carta actual"}
            </button>
          ))}
        </div>

        <BusyButton
          onClick={importar}
          disabled={!texto.trim() || resumen?.ok === false}
          className="mt-3 rounded-xl border-2 border-ink bg-ink px-4 py-2 text-sm font-semibold text-canvas disabled:opacity-40"
        >
          Importar carta
        </BusyButton>
      </div>

      <div className="rounded-2xl border-2 border-red-600 bg-card p-4">
        <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-red-700">
          <Trash2 className="size-5" /> Eliminar toda la carta
        </h3>
        <p className="mt-1 text-sm text-ink/70">
          Borra las {menu.length} productos y {categories.length} categorías actuales. Los pedidos
          ya cobrados conservan su nombre y precio. Escribe <b>ELIMINAR</b> para confirmar.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            value={confirmar}
            onChange={(e) => setConfirmar(e.target.value)}
            placeholder="ELIMINAR"
            className="rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm"
          />
          <BusyButton
            onClick={vaciar}
            disabled={confirmar.trim().toUpperCase() !== "ELIMINAR"}
            className="rounded-xl border-2 border-red-600 bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
          >
            Eliminar carta completa
          </BusyButton>
        </div>
      </div>
    </div>
  );
}
