export interface PublicOrderCartLine {
  productId?: string;
  name: string;
  qty: number;
  unitPrice?: number;
  available?: boolean;
}

export interface PublicOrderMessageLine {
  name: string;
  qty: number;
  unitPrice: number;
}

export interface PublicOrderMessageInput {
  restaurant: string;
  branch: string;
  customerName: string;
  customerPhone: string;
  fulfilment: "retiro" | "despacho";
  address?: string;
  note?: string;
  lines: PublicOrderMessageLine[];
}

const CART_PREFIX = "bjresto-public-order-cart:v1:";
const MAX_LINE_QTY = 30;

function normalizedName(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es-CL");
}

function cartStorageKey(branch: string): string {
  return `${CART_PREFIX}${encodeURIComponent(branch.trim().toLowerCase())}`;
}

export function addPublicOrderLine(
  lines: PublicOrderCartLine[],
  product: {
    productId?: string;
    name: string;
    unitPrice?: number;
    available?: boolean;
  },
): PublicOrderCartLine[] {
  const name = product.name.trim();
  if (!name) return lines;
  const index = lines.findIndex((line) =>
    product.productId && line.productId
      ? line.productId === product.productId
      : normalizedName(line.name) === normalizedName(name),
  );
  if (index < 0) {
    return [
      ...lines,
      {
        ...(product.productId ? { productId: product.productId } : {}),
        ...(product.unitPrice !== undefined ? { unitPrice: product.unitPrice } : {}),
        ...(product.available !== undefined ? { available: product.available } : {}),
        name,
        qty: 1,
      },
    ];
  }

  return lines.map((line, lineIndex) => {
    if (lineIndex !== index) return line;
    const productId = line.productId || product.productId;
    const unitPrice = product.unitPrice ?? line.unitPrice;
    const available = product.available ?? line.available;
    return {
      ...line,
      ...(productId ? { productId } : {}),
      ...(unitPrice !== undefined ? { unitPrice } : {}),
      ...(available !== undefined ? { available } : {}),
      name,
      qty: Math.min(MAX_LINE_QTY, line.qty + 1),
    };
  });
}

export function removePublicOrderLine(
  lines: PublicOrderCartLine[],
  product: { productId?: string; name: string },
): PublicOrderCartLine[] {
  return lines
    .map((line) => {
      const matches =
        product.productId && line.productId
          ? line.productId === product.productId
          : normalizedName(line.name) === normalizedName(product.name);
      return matches ? { ...line, qty: line.qty - 1 } : line;
    })
    .filter((line) => line.qty > 0);
}

export function readPublicOrderCart(branch: string): PublicOrderCartLine[] {
  if (typeof window === "undefined" || !branch.trim()) return [];
  try {
    const raw = window.localStorage.getItem(cartStorageKey(branch));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (line): line is Record<string, unknown> =>
          Boolean(line) && typeof line === "object" && !Array.isArray(line),
      )
      .map((line) => ({
        ...(typeof line["productId"] === "string"
          ? { productId: line["productId"].slice(0, 120) }
          : {}),
        ...(typeof line["unitPrice"] === "number" &&
        Number.isFinite(line["unitPrice"]) &&
        line["unitPrice"] >= 0
          ? { unitPrice: line["unitPrice"] }
          : {}),
        ...(typeof line["available"] === "boolean" ? { available: line["available"] } : {}),
        name: typeof line["name"] === "string" ? line["name"].trim().slice(0, 120) : "",
        qty:
          typeof line["qty"] === "number" && Number.isFinite(line["qty"])
            ? Math.max(1, Math.min(MAX_LINE_QTY, Math.floor(line["qty"])))
            : 1,
      }))
      .filter((line) => line.name.length > 0)
      .slice(0, 50);
  } catch {
    return [];
  }
}

export function writePublicOrderCart(branch: string, lines: PublicOrderCartLine[]): void {
  if (typeof window === "undefined" || !branch.trim()) return;
  try {
    const safeLines = lines
      .filter((line) => line.name.trim())
      .slice(0, 50)
      .map((line) => ({
        productId: line.productId?.slice(0, 120),
        ...(line.unitPrice !== undefined && Number.isFinite(line.unitPrice) && line.unitPrice >= 0
          ? { unitPrice: line.unitPrice }
          : {}),
        ...(line.available !== undefined ? { available: line.available } : {}),
        name: line.name.trim().slice(0, 120),
        qty: Math.max(1, Math.min(MAX_LINE_QTY, Math.floor(line.qty))),
      }));
    window.localStorage.setItem(cartStorageKey(branch), JSON.stringify(safeLines));
  } catch {
    // El carrito sigue funcionando en memoria si el dispositivo bloquea el almacenamiento.
  }
}

export function formatPublicOrderMessage(input: PublicOrderMessageInput): string {
  const money = new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  });
  const total = input.lines.reduce((sum, line) => sum + line.qty * line.unitPrice, 0);
  const fulfilmentLabel =
    input.fulfilment === "despacho" ? "Consulta por despacho" : "Retiro en el local";
  const lines = [
    `Hola ${input.restaurant}, quiero hacer un pedido.`,
    `Sucursal: ${input.branch}`,
    `Nombre: ${input.customerName.trim()}`,
    `Teléfono: ${input.customerPhone.trim()}`,
    `Modalidad: ${fulfilmentLabel}`,
    ...(input.fulfilment === "despacho" && input.address?.trim()
      ? [`Dirección: ${input.address.trim()}`]
      : []),
    "",
    "Pedido:",
    ...input.lines.map(
      (line) => `• ${line.name} × ${line.qty} — ${money.format(line.qty * line.unitPrice)}`,
    ),
    `Total estimado: ${money.format(total)}`,
    ...(input.note?.trim() ? [`Nota: ${input.note.trim()}`] : []),
    "",
    "Quedo atento/a a la confirmación del local. Gracias.",
  ];
  return lines.join("\n");
}
