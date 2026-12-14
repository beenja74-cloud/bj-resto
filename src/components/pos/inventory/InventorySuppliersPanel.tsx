import { useEffect, useMemo, useState } from "react";
import { Truck, Plus, Trash2, ClipboardList, PackageCheck } from "lucide-react";
import { toast } from "sonner";
import { BusyButton } from "@/components/pos/Loaders";
import type { InventoryItem } from "@/lib/pos-data";
import { supabase } from "@/integrations/supabase/client";

type Supplier = {
  id: string;
  name: string;
  tax_id: string | null;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  payment_terms: string | null;
  notes: string | null;
  active: boolean;
};
type Purchase = {
  id: string;
  status: string;
  invoice_number: string | null;
  total: number;
  ordered_at: string;
  supplier_name: string | null;
};

const emptySupplier = {
  name: "",
  taxId: "",
  contact: "",
  phone: "",
  email: "",
  address: "",
  terms: "",
  notes: "",
};

async function resolveActiveBranchId(): Promise<string> {
  const { data, error } = await supabase.rpc("pos_sucursal_actual");
  if (error || !data) throw new Error("No pudimos resolver la sucursal activa");
  return String(data);
}

export function InventorySuppliersPanel({
  items,
  readOnly,
}: {
  items: InventoryItem[];
  readOnly: boolean;
}) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [supplier, setSupplier] = useState(emptySupplier);
  const [editing, setEditing] = useState<string | null>(null);
  const [purchaseSupplier, setPurchaseSupplier] = useState("");
  const [purchaseItem, setPurchaseItem] = useState("");
  const [purchaseQty, setPurchaseQty] = useState(1);
  const [purchaseCost, setPurchaseCost] = useState(0);
  const [invoice, setInvoice] = useState("");
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [branchId, setBranchId] = useState("");

  async function load() {
    setLoading(true);
    try {
      // No usamos saas_panel_json()[0]: devuelve la primera sucursal del
      // administrador, que puede no ser el local abierto en esta pestaña.
      const activeBranch = await resolveActiveBranchId();
      setBranchId(activeBranch);
      const [s, p] = await Promise.all([
        supabase.rpc("inventory_suppliers_list", { p_sucursal: activeBranch }),
        supabase.rpc("inventory_purchases_list", { p_sucursal: activeBranch }),
      ]);
      if (s.error) toast.error(s.error.message);
      if (p.error) toast.error(p.error.message);
      setSuppliers((s.data ?? []) as Supplier[]);
      setPurchases((p.data ?? []) as Purchase[]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No pudimos cargar el inventario");
    }
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  const selectedSupplier = useMemo(
    () => suppliers.find((x) => x.id === purchaseSupplier),
    [purchaseSupplier, suppliers],
  );
  const selectedItem = useMemo(
    () => items.find((x) => x.id === purchaseItem),
    [items, purchaseItem],
  );

  async function saveSupplier(): Promise<void> {
    if (!supplier.name.trim()) {
      toast.error("Escribe el nombre del proveedor");
      return;
    }
    const { error } = await supabase.rpc("inventory_supplier_save", {
      p_id: editing,
      p_sucursal: branchId || null,
      p_name: supplier.name.trim(),
      p_tax_id: supplier.taxId || null,
      p_contact_name: supplier.contact || null,
      p_phone: supplier.phone || null,
      p_email: supplier.email || null,
      p_address: supplier.address || null,
      p_payment_terms: supplier.terms || null,
      p_notes: supplier.notes || null,
      p_active: true,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(editing ? "Proveedor actualizado" : "Proveedor guardado");
    setSupplier(emptySupplier);
    setEditing(null);
    await load();
  }

  async function removeSupplier(id: string): Promise<void> {
    const { error } = await supabase.rpc("inventory_supplier_delete", {
      p_id: id,
      p_sucursal: branchId || null,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Proveedor eliminado");
    await load();
  }

  async function createPurchase(): Promise<void> {
    if (!selectedSupplier || !selectedItem || purchaseQty <= 0 || !branchId) {
      toast.error("Elige proveedor, insumo y cantidad");
      return;
    }
    const activeBranch = await resolveActiveBranchId().catch((error) => {
      toast.error(
        error instanceof Error ? error.message : "No pudimos resolver la sucursal activa",
      );
      return null;
    });
    if (!activeBranch) return;
    const { error } = await supabase.rpc("inventory_purchase_create", {
      p_sucursal: activeBranch,
      p_supplier: selectedSupplier.id,
      p_lines: [
        {
          inventory_item_id: selectedItem.id,
          qty: purchaseQty,
          unit_cost: purchaseCost,
          description: selectedItem.name,
        },
      ],
      p_invoice: invoice || null,
      p_notes: null,
      p_created_by: "inventario",
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Compra registrada");
    setPurchaseItem("");
    setPurchaseQty(1);
    setPurchaseCost(0);
    setInvoice("");
    await load();
  }

  async function receive(purchaseId: string): Promise<void> {
    const activeBranch = await resolveActiveBranchId().catch((error) => {
      toast.error(
        error instanceof Error ? error.message : "No pudimos resolver la sucursal activa",
      );
      return null;
    });
    if (!activeBranch) return;
    const { error } = await supabase.rpc("inventory_purchase_receive", {
      p_purchase: purchaseId,
      p_sucursal: activeBranch,
      p_received_by: "inventario",
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Entrega recibida y stock actualizado");
    await load();
  }

  function editSupplier(s: Supplier) {
    setEditing(s.id);
    setSupplier({
      name: s.name,
      taxId: s.tax_id ?? "",
      contact: s.contact_name ?? "",
      phone: s.phone ?? "",
      email: s.email ?? "",
      address: s.address ?? "",
      terms: s.payment_terms ?? "",
      notes: s.notes ?? "",
    });
  }

  return (
    <section className="pop-lg mt-6 rounded-2xl border-2 border-ink bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Truck className="size-5" />
            <h3 className="font-display text-lg font-semibold">Proveedores, compras y entregas</h3>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-ink/60">
            Cada sucursal guarda sus propios contactos, compras y entregas. Coca-Cola o el señor del
            pan pueden existir en varios locales sin que una sucursal vea o modifique la otra.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="rounded-xl border-2 border-ink bg-lime px-3 py-2 text-sm font-semibold"
        >
          {open ? "Ocultar módulo" : "Abrir proveedores"}
        </button>
      </div>
      {open && (
        <div className="mt-5 space-y-5">
          {!readOnly && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void saveSupplier();
              }}
              className="grid gap-2 rounded-xl border-2 border-ink/15 bg-canvas p-3 sm:grid-cols-4"
            >
              <input
                value={supplier.name}
                onChange={(e) => setSupplier({ ...supplier, name: e.target.value })}
                placeholder="Proveedor · Coca-Cola"
                className="rounded-lg border-2 border-ink bg-card px-3 py-2 text-sm sm:col-span-2"
              />
              <input
                value={supplier.taxId}
                onChange={(e) => setSupplier({ ...supplier, taxId: e.target.value })}
                placeholder="RUT / identificación"
                className="rounded-lg border-2 border-ink bg-card px-3 py-2 text-sm"
              />
              <input
                value={supplier.contact}
                onChange={(e) => setSupplier({ ...supplier, contact: e.target.value })}
                placeholder="Contacto"
                className="rounded-lg border-2 border-ink bg-card px-3 py-2 text-sm"
              />
              <input
                value={supplier.phone}
                onChange={(e) => setSupplier({ ...supplier, phone: e.target.value })}
                placeholder="Teléfono"
                className="rounded-lg border-2 border-ink bg-card px-3 py-2 text-sm"
              />
              <input
                value={supplier.email}
                onChange={(e) => setSupplier({ ...supplier, email: e.target.value })}
                placeholder="Correo"
                className="rounded-lg border-2 border-ink bg-card px-3 py-2 text-sm"
              />
              <input
                value={supplier.address}
                onChange={(e) => setSupplier({ ...supplier, address: e.target.value })}
                placeholder="Dirección de despacho"
                className="rounded-lg border-2 border-ink bg-card px-3 py-2 text-sm sm:col-span-2"
              />
              <input
                value={supplier.terms}
                onChange={(e) => setSupplier({ ...supplier, terms: e.target.value })}
                placeholder="Pago: contado / 30 días"
                className="rounded-lg border-2 border-ink bg-card px-3 py-2 text-sm"
              />
              <input
                value={supplier.notes}
                onChange={(e) => setSupplier({ ...supplier, notes: e.target.value })}
                placeholder="Notas y horarios"
                className="rounded-lg border-2 border-ink bg-card px-3 py-2 text-sm sm:col-span-2"
              />
              <div className="flex gap-2 sm:col-span-4">
                <BusyButton
                  type="submit"
                  busyLabel="Guardando…"
                  className="rounded-lg border-2 border-ink bg-lime px-3 py-2 text-sm font-semibold"
                >
                  <Plus className="mr-1 inline size-4" />
                  {editing ? "Actualizar proveedor" : "Agregar proveedor"}
                </BusyButton>
                {editing && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(null);
                      setSupplier(emptySupplier);
                    }}
                    className="rounded-lg border-2 border-ink bg-card px-3 py-2 text-sm"
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </form>
          )}
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="rounded-xl border-2 border-ink/15 p-3">
              <h4 className="mb-2 flex items-center gap-2 font-semibold">
                <Truck className="size-4" />
                Proveedores de esta sucursal
              </h4>
              {loading ? (
                <p className="text-sm text-ink/50">Cargando proveedores…</p>
              ) : suppliers.length === 0 ? (
                <p className="text-sm text-ink/50">Todavía no hay proveedores registrados.</p>
              ) : (
                <div className="space-y-2">
                  {suppliers.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center gap-2 rounded-lg border border-ink/15 bg-canvas px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{s.name}</p>
                        <p className="truncate text-xs text-ink/55">
                          {[s.contact_name, s.phone, s.email].filter(Boolean).join(" · ") ||
                            "Sin contacto agregado"}
                        </p>
                      </div>
                      {!readOnly && (
                        <>
                          <button
                            type="button"
                            onClick={() => editSupplier(s)}
                            className="rounded-lg border border-ink/30 px-2 py-1 text-xs"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeSupplier(s.id)}
                            className="rounded-lg border border-ink/30 p-1 text-coral"
                            aria-label={`Eliminar ${s.name}`}
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            {!readOnly && (
              <div className="rounded-xl border-2 border-ink/15 p-3">
                <h4 className="mb-2 flex items-center gap-2 font-semibold">
                  <ClipboardList className="size-4" />
                  Registrar compra
                </h4>
                <div className="grid gap-2 sm:grid-cols-2">
                  <select
                    value={purchaseSupplier}
                    onChange={(e) => setPurchaseSupplier(e.target.value)}
                    className="rounded-lg border-2 border-ink bg-canvas px-3 py-2 text-sm"
                  >
                    <option value="">Proveedor…</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={purchaseItem}
                    onChange={(e) => setPurchaseItem(e.target.value)}
                    className="rounded-lg border-2 border-ink bg-canvas px-3 py-2 text-sm"
                  >
                    <option value="">Insumo…</option>
                    {items.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={purchaseQty}
                    onChange={(e) => setPurchaseQty(Number(e.target.value))}
                    placeholder="Cantidad"
                    className="rounded-lg border-2 border-ink bg-canvas px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={purchaseCost}
                    onChange={(e) => setPurchaseCost(Number(e.target.value))}
                    placeholder="Costo unitario"
                    className="rounded-lg border-2 border-ink bg-canvas px-3 py-2 text-sm"
                  />
                  <input
                    value={invoice}
                    onChange={(e) => setInvoice(e.target.value)}
                    placeholder="Factura / OC"
                    className="rounded-lg border-2 border-ink bg-canvas px-3 py-2 text-sm sm:col-span-2"
                  />
                </div>
                <BusyButton
                  onClick={createPurchase}
                  busyLabel="Registrando…"
                  className="mt-2 rounded-lg border-2 border-ink bg-butter px-3 py-2 text-sm font-semibold"
                >
                  Registrar compra
                </BusyButton>
              </div>
            )}
          </div>
          <div className="rounded-xl border-2 border-ink/15 p-3">
            <h4 className="mb-2 flex items-center gap-2 font-semibold">
              <PackageCheck className="size-4" />
              Compras y entregas
            </h4>
            {purchases.length === 0 ? (
              <p className="text-sm text-ink/50">No hay compras registradas en esta sucursal.</p>
            ) : (
              <div className="space-y-2">
                {purchases.map((p) => {
                  const name = p.supplier_name;
                  return (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center gap-2 rounded-lg border border-ink/15 bg-canvas px-3 py-2 text-sm"
                    >
                      <span className="min-w-36 flex-1">
                        <strong>{name ?? "Proveedor"}</strong>
                        <span className="block text-xs text-ink/55">
                          {p.invoice_number ? `Factura ${p.invoice_number} · ` : ""}
                          {new Date(p.ordered_at).toLocaleDateString("es-CL")}
                        </span>
                      </span>
                      <span className="rounded-full border border-ink/30 px-2 py-1 text-xs font-semibold">
                        {p.status}
                      </span>
                      <span className="font-semibold">
                        ${Number(p.total).toLocaleString("es-CL")}
                      </span>
                      {!readOnly && p.status !== "recibida" && p.status !== "anulada" && (
                        <BusyButton
                          onClick={() => receive(p.id)}
                          busyLabel="…"
                          className="rounded-lg border-2 border-ink bg-lime px-2 py-1 text-xs font-semibold"
                        >
                          Recibir entrega
                        </BusyButton>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
