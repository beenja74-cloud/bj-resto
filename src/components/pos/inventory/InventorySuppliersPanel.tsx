import { useEffect, useMemo, useState } from "react";
import { Truck, Plus, Trash2, ClipboardList, PackageCheck } from "lucide-react";
import { toast } from "sonner";
import { BusyButton } from "@/components/pos/Loaders";
import type { InventoryItem } from "@/lib/pos-data";
import type { Supplier } from "@/lib/services/inventario-service";
import { useProveedores } from "@/modules/inventario/proveedores-store";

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

function errorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "issues" in error) {
    const issues = (error as { issues?: Array<{ message?: string }> }).issues;
    if (issues?.[0]?.message) return issues[0].message;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

/**
 * Proveedores, compras y entregas de la sucursal activa.
 * Datos y acciones vienen del motor inventario (`useProveedores`), que
 * resuelve la sucursal en servidor en cada llamada; este panel sólo guarda
 * borradores de formulario. `readOnly` oculta acciones, pero la autorización
 * real la dan RLS y los RPC.
 */
export function InventorySuppliersPanel({
  items,
  readOnly,
}: {
  items: InventoryItem[];
  readOnly: boolean;
}) {
  const suppliers = useProveedores((s) => s.suppliers);
  const purchases = useProveedores((s) => s.purchases);
  const loaded = useProveedores((s) => s.loaded);
  const storeLoading = useProveedores((s) => s.loading);
  const loadStore = useProveedores((s) => s.load);
  const saveSupplierAction = useProveedores((s) => s.saveSupplier);
  const removeSupplierAction = useProveedores((s) => s.removeSupplier);
  const createPurchaseAction = useProveedores((s) => s.createPurchase);
  const receivePurchaseAction = useProveedores((s) => s.receivePurchase);
  const loading = storeLoading && !loaded;
  const [supplier, setSupplier] = useState(emptySupplier);
  const [editing, setEditing] = useState<string | null>(null);
  const [purchaseSupplier, setPurchaseSupplier] = useState("");
  const [purchaseItem, setPurchaseItem] = useState("");
  const [purchaseQty, setPurchaseQty] = useState(1);
  const [purchaseCost, setPurchaseCost] = useState(0);
  const [invoice, setInvoice] = useState("");
  const [open, setOpen] = useState(false);

  async function load() {
    try {
      await loadStore();
    } catch (error) {
      toast.error(errorMessage(error, "No pudimos cargar el inventario"));
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    try {
      await saveSupplierAction({
        id: editing,
        name: supplier.name,
        taxId: supplier.taxId,
        contactName: supplier.contact,
        phone: supplier.phone,
        email: supplier.email,
        address: supplier.address,
        paymentTerms: supplier.terms,
        notes: supplier.notes,
        active: true,
      });
    } catch (error) {
      toast.error(errorMessage(error, "No pudimos guardar el proveedor"));
      return;
    }
    toast.success(editing ? "Proveedor actualizado" : "Proveedor guardado");
    setSupplier(emptySupplier);
    setEditing(null);
  }

  async function removeSupplier(id: string): Promise<void> {
    try {
      await removeSupplierAction(id);
    } catch (error) {
      toast.error(errorMessage(error, "No pudimos eliminar el proveedor"));
      return;
    }
    toast.success("Proveedor eliminado");
  }

  async function createPurchase(): Promise<void> {
    if (!selectedSupplier || !selectedItem || purchaseQty <= 0) {
      toast.error("Elige proveedor, insumo y cantidad");
      return;
    }
    try {
      await createPurchaseAction({
        supplierId: selectedSupplier.id,
        lines: [
          {
            inventoryItemId: selectedItem.id,
            qty: purchaseQty,
            unitCost: purchaseCost,
            description: selectedItem.name,
          },
        ],
        invoice,
        createdBy: "inventario",
      });
    } catch (error) {
      toast.error(errorMessage(error, "No pudimos registrar la compra"));
      return;
    }
    toast.success("Compra registrada");
    setPurchaseItem("");
    setPurchaseQty(1);
    setPurchaseCost(0);
    setInvoice("");
  }

  async function receive(purchaseId: string): Promise<void> {
    try {
      await receivePurchaseAction(purchaseId, { receivedBy: "inventario" });
    } catch (error) {
      toast.error(errorMessage(error, "No pudimos recibir la entrega"));
      return;
    }
    toast.success("Entrega recibida y stock actualizado");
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
