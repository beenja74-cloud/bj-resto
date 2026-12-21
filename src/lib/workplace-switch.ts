import { canLeaveWorkplace, chooseEntryLocal, entryUrl, type EntryLocal } from "./entry-routing";

interface SwitchDependencies {
  currentSlug: string | null;
  verifyLocals: () => Promise<EntryLocal[]>;
  pending: () => { count: number; syncing: boolean };
  pause: () => (() => void) | undefined;
  clearPrivateQueries: () => Promise<void>;
  reload: (local: EntryLocal, destination: string) => void;
}

/** Verify again at selection time; never move queued work or in-memory state. */
export async function switchWorkplace(
  slug: string,
  dependencies: SwitchDependencies,
): Promise<void> {
  if (slug === dependencies.currentSlug) return;
  const checkPending = () => {
    const pending = dependencies.pending();
    if (!canLeaveWorkplace(pending.count, pending.syncing)) {
      throw new Error(
        "Hay operaciones pendientes de este local. Sincronízalas antes de cambiar; no se borrarán.",
      );
    }
  };
  checkPending();
  const local = chooseEntryLocal(await dependencies.verifyLocals(), slug);
  if (!local) throw new Error("Ya no tienes acceso a este local. Actualiza la lista y elige otro.");
  checkPending();
  const resume = dependencies.pause();
  try {
    await dependencies.clearPrivateQueries();
    checkPending();
    // Go to the chief's summary, not a table/order from the previous branch.
    dependencies.reload(local, entryUrl("/auth", local.slug));
  } catch (error) {
    resume?.();
    throw error;
  }
}
