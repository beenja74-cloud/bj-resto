import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Loader2, LogOut, Store, UserRound, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth-context";
import { accountLocals } from "@/lib/account-locals";
import { canLeaveWorkplace, entryUrl, type EntryLocal } from "@/lib/entry-routing";
import { getOfflineState } from "@/lib/offline-queue";
import { irASucursal, sucursalActiva, sucursalSlug } from "@/lib/sucursal";
import { ROLE_LABEL } from "@/lib/access";
import { switchWorkplace } from "@/lib/workplace-switch";

export function SessionControls({ onLeaving }: { onLeaving?: () => () => void }) {
  const { session, signOut } = useAuth();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [locals, setLocals] = useState<EntryLocal[]>([]);
  const [error, setError] = useState("");
  const switching = useRef(false);
  const [changing, setChanging] = useState(false);
  if (!session) return null;
  const currentSlug = sucursalSlug();
  const currentName = sucursalActiva()?.nombre ?? session.sucursalNombre ?? "Local de trabajo";

  async function verifyLocals() {
    const { supabase } = await import("@/integrations/supabase/client");
    const { data, error: authError } = await supabase.auth.getUser();
    if (authError || !data.user?.email)
      throw new Error("Necesitas volver a ingresar con tu correo.");
    return accountLocals(data.user.email);
  }

  function canLeave(): boolean {
    const pending = getOfflineState();
    if (!canLeaveWorkplace(pending.ops.length, pending.syncing)) {
      toast.warning(
        "Hay operaciones pendientes de este local. Sincronízalas antes de cambiar de local o persona; no se borrarán.",
      );
      return false;
    }
    return true;
  }
  async function prepare() {
    await queryClient.cancelQueries({
      predicate: (query) => query.queryKey[0] !== "startup-style",
    });
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "startup-style" });
  }
  async function exit(changePerson = false, changeLocal = false) {
    if (!session || busy || !canLeave()) return;
    setBusy(true);
    const slug = changeLocal ? null : sucursalSlug();
    const destination =
      changePerson || changeLocal ? (session.kind === "staff" ? "/ingreso" : "/auth") : "/entrar";
    const resume = onLeaving?.();
    try {
      await prepare();
      await signOut();
      window.location.replace(entryUrl(destination, slug));
    } catch {
      resume?.();
      toast.error("No pudimos cerrar la sesión. Reintenta antes de cambiar de persona.");
      setBusy(false);
    }
  }
  async function loadLocals() {
    if (!session || busy || !canLeave()) return;
    if (session.kind === "staff") {
      await exit(false, true);
      return;
    }
    setOpen(true);
    setBusy(true);
    setError("");
    setLocals([]);
    try {
      const list = await verifyLocals();
      if (!list.length)
        throw new Error(
          "No encontramos locales asignados a tu cuenta. Pide ayuda al administrador.",
        );
      setLocals(list);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No pudimos cargar tus locales.");
    } finally {
      setBusy(false);
    }
  }
  async function choose(local: EntryLocal) {
    if (
      !session ||
      session.kind !== "admin" ||
      busy ||
      switching.current ||
      local.slug === currentSlug ||
      !canLeave() ||
      !locals.some((item) => item.slug === local.slug)
    )
      return;
    switching.current = true;
    setBusy(true);
    setChanging(true);
    setError("");
    try {
      await switchWorkplace(local.slug, {
        currentSlug,
        verifyLocals,
        pending: () => {
          const state = getOfflineState();
          return { count: state.ops.length, syncing: state.syncing };
        },
        pause: () => onLeaving?.(),
        clearPrivateQueries: prepare,
        reload: irASucursal,
      });
    } catch (failure) {
      switching.current = false;
      setChanging(false);
      setBusy(false);
      setError(
        failure instanceof Error ? failure.message : "No pudimos cambiar de local. Reintenta.",
      );
    }
  }
  return (
    <>
      {session.kind === "admin" && (
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => void loadLocals()}
          aria-label={`Cambiar local: ${currentName}`}
          title={currentName}
          className="min-h-10 min-w-0 max-w-48 border-ink/20 bg-card text-ink"
        >
          <Store className="shrink-0" aria-hidden />
          <span className="min-w-0 truncate">{currentName}</span>
          <ChevronDown className="shrink-0" aria-hidden />
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            aria-label="Opciones de mi sesión"
            className="min-h-10 border-ink/20 bg-card text-ink"
          >
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : <UserRound aria-hidden />}
            <span>Mi sesión</span>
            <ChevronDown aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="z-[110] w-64 bg-card text-ink">
          <DropdownMenuLabel className="break-words font-normal">
            <span className="block font-semibold">{session.name}</span>
            <span className="block text-xs text-ink/60">{ROLE_LABEL[session.role]}</span>
            <span className="block text-xs">
              {sucursalActiva()?.nombre ?? session.sucursalNombre ?? "Local de trabajo"}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void loadLocals()}>
            <Store aria-hidden />
            Cambiar local
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void exit(true)}>
            <Users aria-hidden />
            Cambiar persona
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void exit()}>
            <LogOut aria-hidden />
            Cerrar sesión
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!changing) setOpen(value);
        }}
      >
        <DialogContent
          className="z-[110] max-h-[calc(100dvh-2rem)] max-w-[min(28rem,calc(100vw-2rem))] overflow-y-auto bg-card text-ink"
          onEscapeKeyDown={(event) => {
            if (changing) event.preventDefault();
          }}
          onPointerDownOutside={(event) => {
            if (changing) event.preventDefault();
          }}
        >
          <DialogTitle>Cambiar local</DialogTitle>
          <DialogDescription>Locales asignados a tu cuenta.</DialogDescription>
          {busy && (
            <p role="status" className="flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              {changing ? "Abriendo el local seleccionado…" : "Buscando tus locales…"}
            </p>
          )}
          {error && (
            <>
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
              <Button variant="outline" onClick={() => void loadLocals()}>
                Reintentar
              </Button>
            </>
          )}
          {!busy && (
            <div className="space-y-2">
              {locals.map((local) => (
                <Button
                  key={local.slug}
                  variant="outline"
                  disabled={local.slug === currentSlug}
                  onClick={() => void choose(local)}
                  className="h-auto min-h-12 w-full justify-start whitespace-normal text-left"
                >
                  <Store className="shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1 break-words">{local.nombre}</span>
                  {local.slug === currentSlug && (
                    <span className="flex shrink-0 items-center gap-1 text-xs">
                      <Check className="size-4" aria-hidden />
                      Actual
                    </span>
                  )}
                </Button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
