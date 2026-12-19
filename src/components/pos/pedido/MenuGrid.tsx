import { memo, useEffect, useMemo, useState } from "react";
import { LayoutGrid, List, Search, X } from "lucide-react";
import { formatCLP, type MenuCategory, type MenuItem, type OrderLine } from "@/lib/pos-data";

interface Props {
  categories: MenuCategory[];
  activeCategory: string;
  onCategory: (id: string) => void;
  items: MenuItem[];
  lines: OrderLine[];
  onPick: (item: MenuItem) => void;
}

type MenuView = "grid" | "list";
const VIEW_KEY = "pos-menu-view";

/** Menú del garzón: búsqueda global por nombre, descripción, detalle o estación. */
export function MenuGrid({ items, lines, onPick }: Props) {
  const [view, setView] = useState<MenuView>("list");
  const [query, setQuery] = useState("");
  const selectedItemIds = useMemo(() => new Set(lines.map((line) => line.itemId)), [lines]);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visibleItems = useMemo(
    () =>
      normalizedQuery
        ? items.filter((item) =>
            [item.name, item.description, item.details, item.station]
              .filter(Boolean)
              .some((value) => value!.toLocaleLowerCase().includes(normalizedQuery)),
          )
        : items,
    [items, normalizedQuery],
  );

  useEffect(() => {
    const saved = window.localStorage.getItem(VIEW_KEY);
    if (saved === "grid" || saved === "list") setView(saved);
  }, []);

  const pick = (next: MenuView) => {
    setView(next);
    window.localStorage.setItem(VIEW_KEY, next);
  };

  return (
    <>
      <div className="sticky top-0 z-10 mb-3 rounded-xl border-2 border-ink bg-card/95 p-2 backdrop-blur">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink/45" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar producto…"
            aria-label="Buscar producto"
            autoComplete="off"
            className="w-full rounded-lg border-2 border-ink bg-canvas py-2.5 pl-9 pr-9 text-sm outline-none focus:ring-2 focus:ring-lime"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Limpiar búsqueda de productos"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink/55 hover:bg-ink/10"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <p className="px-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/45">
          {normalizedQuery
            ? `${visibleItems.length} resultado(s)`
            : `${items.length} productos · escribe para filtrar`}
        </p>
      </div>

      <div className="mb-2 flex justify-end">
        <div className="flex overflow-hidden rounded-lg border-2 border-ink bg-card">
          <button
            onClick={() => pick("grid")}
            aria-label="Ver como grilla con fotos"
            title="Grilla con fotos"
            className={`pop flex items-center gap-1 px-2 py-1 text-[11px] font-semibold ${view === "grid" ? "bg-ink text-canvas" : ""}`}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> Fotos
          </button>
          <button
            onClick={() => pick("list")}
            aria-label="Ver como lista compacta"
            title="Lista compacta"
            className={`pop flex items-center gap-1 border-l-2 border-ink px-2 py-1 text-[11px] font-semibold ${view === "list" ? "bg-ink text-canvas" : ""}`}
          >
            <List className="h-3.5 w-3.5" /> Lista
          </button>
        </div>
      </div>

      {view === "list" ? (
        <div className="flex flex-col gap-1.5">
          {visibleItems.map((item) => (
            <MenuListItem
              key={item.id}
              item={item}
              alreadyIn={selectedItemIds.has(item.id)}
              onPick={onPick}
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 sm:gap-4">
          {visibleItems.map((item) => (
            <MenuCardItem
              key={item.id}
              item={item}
              alreadyIn={selectedItemIds.has(item.id)}
              onPick={onPick}
            />
          ))}
        </div>
      )}
      {visibleItems.length === 0 && (
        <p className="rounded-xl border-2 border-dashed border-ink/40 p-6 text-center text-sm text-ink/55">
          No encontramos productos para «{query}».
        </p>
      )}
    </>
  );
}

const MenuListItem = memo(function MenuListItem({
  item,
  alreadyIn,
  onPick,
}: {
  item: MenuItem;
  alreadyIn: boolean;
  onPick: (item: MenuItem) => void;
}) {
  return (
    <button
      disabled={!item.available}
      onClick={() => onPick(item)}
      className="pop relative flex items-center gap-2.5 rounded-xl border-2 border-ink bg-card p-2 text-left disabled:opacity-40"
    >
      {item.imageUrl && (
        <img
          src={item.imageUrl}
          alt={item.name}
          loading="lazy"
          className="h-11 w-11 shrink-0 rounded-lg border-2 border-ink object-cover"
        />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-sm font-semibold">{item.name}</p>
        <p className="text-[10px] uppercase tracking-[0.14em] text-ink/50">
          {item.station}
          {item.available ? "" : " · sin stock"}
          {alreadyIn ? " · en comanda" : ""}
        </p>
      </div>
      <p className="shrink-0 font-display text-base font-bold">{formatCLP(item.price)}</p>
    </button>
  );
});

const MenuCardItem = memo(function MenuCardItem({
  item,
  alreadyIn,
  onPick,
}: {
  item: MenuItem;
  alreadyIn: boolean;
  onPick: (item: MenuItem) => void;
}) {
  return (
    <button
      disabled={!item.available}
      onClick={() => onPick(item)}
      className="pop relative flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-ink bg-card text-left disabled:opacity-40"
    >
      {alreadyIn && (
        <span className="absolute right-2 top-2 z-10 rounded-lg border-2 border-ink bg-butter px-1.5 py-0.5 text-[10px] font-bold">
          En comanda
        </span>
      )}
      {item.imageUrl ? (
        <img
          src={item.imageUrl}
          alt={item.name}
          loading="lazy"
          className="h-24 w-full border-b-2 border-ink object-cover sm:h-28"
        />
      ) : (
        <div className="grid h-24 w-full place-items-center border-b-2 border-ink bg-butter/40 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/40 sm:h-28">
          Sin foto
        </div>
      )}
      <div className="p-4 pb-0">
        <p className="font-display text-base font-semibold">{item.name}</p>
        <p className="text-[11px] uppercase tracking-[0.14em] text-ink/50">
          {item.station}
          {item.available ? "" : " · sin stock"}
        </p>
      </div>
      <p className="p-4 pt-3 font-display text-lg font-bold">{formatCLP(item.price)}</p>
    </button>
  );
});
