import type { EntryLocal } from "./entry-routing";

const resolving = new Map<string, Promise<EntryLocal[]>>();

/** Share only in-flight work; do not persist or cache authorization decisions. */
export function accountLocals(email: string): Promise<EntryLocal[]> {
  const key = email.trim().toLowerCase();
  const current = resolving.get(key);
  if (current) return current;
  const work = (async () => {
    const { esSuperadminSaas, fetchPanel, fetchSucursalesDeCuenta } = await import("./saas");
    const [superadmin, rows] = await Promise.all([esSuperadminSaas(), fetchPanel()]);
    const ids = superadmin ? null : await fetchSucursalesDeCuenta(key);
    return rows
      .filter(
        (row) =>
          (ids === null || ids.includes(row.id)) && !row.archivada && !row.restaurante_archivado,
      )
      .map((row) => ({ slug: row.slug, nombre: `${row.restaurante} · ${row.nombre}` }));
  })().finally(() => resolving.delete(key));
  resolving.set(key, work);
  return work;
}
