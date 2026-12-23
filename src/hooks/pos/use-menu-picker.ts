import { useState } from "react";
import { toast } from "sonner";

import { CASH_CLOSED_MSG } from "@/lib/cash-gate";
import { lineSignature, type MenuItem, type ModifierOption, type OrderLine } from "@/lib/pos-data";
import { useCarta } from "@/modules/carta/store";
import { usePedidos } from "@/modules/pedidos/store";

interface Args {
  tableId: string;
  lines: OrderLine[];
  seat: number | null;
  cashOpen: boolean;
}

/**
 * Selección de productos, modificadores elegidos, detección de duplicados y
 * corrección de líneas aún no enviadas.
 */
export function useMenuPicker({ tableId, lines, seat, cashOpen }: Args) {
  const menu = useCarta((s) => s.menu);
  const categories = useCarta((s) => s.categories);
  const addLine = usePedidos((s) => s.addLine);
  const changeQty = usePedidos((s) => s.changeQty);
  const updateLine = usePedidos((s) => s.updateLine);

  const [modalItem, setModalItem] = useState<MenuItem | null>(null);
  const [picked, setPicked] = useState<ModifierOption[]>([]);
  const [dupe, setDupe] = useState<{
    item: MenuItem;
    modifiers: ModifierOption[];
    line: OrderLine;
  } | null>(null);
  const [editing, setEditing] = useState<OrderLine | null>(null);
  const [editMods, setEditMods] = useState<ModifierOption[]>([]);

  // La búsqueda de menú opera sobre la carta completa; MenuGrid agrupa por
  // categoría y sólo monta los productos de la sección desplegada.
  const items = menu;
  const editItem = editing ? menu.find((m) => m.id === editing.itemId) : undefined;

  function commitAdd(item: MenuItem, modifiers: ModifierOption[]) {
    if (!cashOpen) {
      toast.error(CASH_CLOSED_MSG);
      return;
    }
    void addLine(tableId, item, modifiers, seat).then(
      () => toast.success(`${item.name} agregado${seat ? ` · comensal ${seat}` : ""}`),
      (e: unknown) => toast.error(e instanceof Error ? e.message : "No se pudo agregar"),
    );
  }

  function tryAdd(item: MenuItem, modifiers: ModifierOption[]) {
    if (!cashOpen) {
      toast.error(CASH_CLOSED_MSG);
      return;
    }
    const sig = lineSignature(item.id, modifiers);
    const existing = lines.find(
      (l) => lineSignature(l.itemId, l.modifiers) === sig && (l.seat ?? null) === seat,
    );
    if (existing) {
      setDupe({ item, modifiers, line: existing });
      return;
    }
    commitAdd(item, modifiers);
  }

  function openItem(item: MenuItem) {
    if (item.modifiers.length === 0) {
      tryAdd(item, []);
      return;
    }
    setPicked([]);
    setModalItem(item);
  }

  function openEdit(line: OrderLine) {
    setEditMods(line.modifiers);
    setEditing(line);
  }

  function toggle(list: ModifierOption[], mod: ModifierOption): ModifierOption[] {
    return list.some((p) => p.id === mod.id) ? list.filter((p) => p.id !== mod.id) : [...list, mod];
  }

  return {
    categories,
    items,
    modalItem,
    setModalItem,
    picked,
    togglePicked: (mod: ModifierOption) => setPicked((prev) => toggle(prev, mod)),
    dupe,
    setDupe,
    editing,
    setEditing,
    editItem,
    editMods,
    toggleEditMod: (mod: ModifierOption) => setEditMods((prev) => toggle(prev, mod)),
    openItem,
    tryAdd,
    commitAdd,
    openEdit,
    /** Duplicado: sumar 1 a la línea existente en vez de crear otra. */
    async addToExisting() {
      if (!dupe) return;
      await changeQty(tableId, dupe.line.id, 1);
      toast.success(`${dupe.item.name}: cantidad actualizada`);
      setDupe(null);
    },
    async saveEdit() {
      if (!editing) return;
      try {
        await updateLine(tableId, editing.id, { modifiers: editMods });
        toast.success("Línea corregida");
      } catch (e: unknown) {
        toast.error(e instanceof Error ? e.message : "No se pudo corregir");
      }
      setEditing(null);
    },
  };
}

export type MenuPicker = ReturnType<typeof useMenuPicker>;
