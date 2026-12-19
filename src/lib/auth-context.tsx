import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { supabase } from "@/integrations/supabase/client";
import { clearPosCache } from "@/lib/pos-cache";
import { flushLogs, logSessionEvent } from "@/lib/logs";
import { dbErrorMessage, describeDbError } from "@/lib/db-errors";
import { clearPosToken, getPosToken, setPosToken } from "@/lib/pos-session";
import {
  DEFAULT_VIEWS,
  dentroDelRol,
  normalizeRole,
  normalizeViews,
  type AppRole,
  type AppSession,
} from "@/lib/access";
import { startSessionRenewal } from "@/lib/pos-renew";
import {
  clearEmergencySession,
  closeEmergencyOnReconnect,
  openEmergencySession,
  readEmergencySession,
  verifyEmergencyPin,
} from "@/lib/emergency";
import { isOffline } from "@/lib/offline-queue";

import { tenantKey } from "@/lib/tenant-storage";
import { entrarASucursal } from "@/lib/sucursal";
import { entryUrl } from "@/lib/entry-routing";

const STAFF_KEY = () => tenantKey("orderly-staff-session");
/**
 * Copia local de la sesión del administrador (id, rol y vistas). Evita volver
 * a consultar `user_roles` en cada arranque y, sobre todo, evita que un fallo
 * momentáneo de red deje la app sin sesión y expulse al usuario.
 *
 * La copia CADUCA: si el equipo pasa más de `ADMIN_CACHE_TTL_MS` sin poder
 * revalidar el rol contra el servidor, deja de valer. Sin esto, un admin
 * degradado a otro rol seguía operando como admin en esa tablet mientras no
 * hubiera internet.
 */
const ADMIN_KEY = () => tenantKey("orderly-admin-session");
const ADMIN_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

interface StoredAdmin {
  session: AppSession;
  /** Última vez que el rol se confirmó contra `user_roles`. */
  verifiedAt: number;
}

function readAdminCache(userId: string): AppSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ADMIN_KEY());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAdmin | AppSession;
    // Formato antiguo (sin marca de tiempo): se descarta y se revalida.
    if (!parsed || !("session" in parsed) || typeof parsed.verifiedAt !== "number") {
      window.localStorage.removeItem(ADMIN_KEY());
      return null;
    }
    if (Date.now() - parsed.verifiedAt > ADMIN_CACHE_TTL_MS) {
      window.localStorage.removeItem(ADMIN_KEY());
      return null;
    }
    return parsed.session?.id === userId ? parsed.session : null;
  } catch {
    return null;
  }
}

function writeAdminCache(session: AppSession) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      ADMIN_KEY(),
      JSON.stringify({ session, verifiedAt: Date.now() } satisfies StoredAdmin),
    );
  } catch {
    /* sin caché la app sigue funcionando */
  }
}

/** Borra la copia local del administrador (rol revocado o sesión inválida). */
function clearAdminCache() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ADMIN_KEY());
  } catch {
    /* nada que limpiar */
  }
}

interface AuthValue {
  session: AppSession | null;
  loading: boolean;
  signInAdmin: (email: string, password: string) => Promise<AppSession>;
  refreshAdmin: (strict?: boolean) => Promise<AppSession | null>;
  /** Envía el enlace para restablecer la contraseña del administrador. */
  resetPassword: (email: string) => Promise<void>;

  locateStaffRut: (rut: string) => Promise<Array<{ slug: string; nombre: string }>>;
  signInPin: (rut: string, pin: string, sucursalSlug?: string) => Promise<AppSession>;
  /** Ingreso de emergencia (sólo sin conexión) con el PIN maestro del equipo. */
  signInEmergency: (person: string, pin: string) => Promise<AppSession>;
  signOut: () => Promise<void>;
}

/**
 * El contexto se guarda en `globalThis` para que una recarga en caliente de
 * este archivo no cree un objeto de contexto nuevo: si eso pasa, el proveedor
 * ya montado sigue usando el contexto viejo y los consumidores ven `null`
 * ("useAuth debe usarse dentro de AuthProvider") con pantalla en blanco.
 */
const globalStore = globalThis as typeof globalThis & {
  __orderlyAuthContext?: ReturnType<typeof createContext<AuthValue | null>>;
};
const AuthContext =
  globalStore.__orderlyAuthContext ??
  (globalStore.__orderlyAuthContext = createContext<AuthValue | null>(null));

function readStaff(): AppSession | null {
  if (typeof window === "undefined") return null;
  // Sin token de turno vigente la sesión local no vale: la base la rechaza.
  if (!getPosToken()) {
    window.localStorage.removeItem(STAFF_KEY());
    return null;
  }
  try {
    const raw = window.localStorage.getItem(STAFF_KEY());
    return raw ? (JSON.parse(raw) as AppSession) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AppSession | null>(null);
  const [loading, setLoading] = useState(true);

  /**
   * Resuelve la sesión del usuario autenticado con correo y la deja aplicada.
   *
   * Orden pensado para que el acceso sea real (no sólo visual) sin expulsar a
   * nadie por un bache de red:
   * 1. `getSession()` lee la sesión guardada en el navegador (sin red).
   * 2. Si existe, se pinta al instante con el rol guardado en caché.
   * 3. `getUser()` revalida el token contra el servidor: si el servidor dice
   *    que ya no vale, se cierra la sesión (antes se confiaba en el token
   *    guardado y bastaba con tenerlo en el navegador).
   * 4. `pos_whoami()` decide el rol y el tipo de sesión. Sin rol reconocido la
   *    sesión NO se abre: antes se creaba una sesión "admin" con rol garzón.
   */
  const resolveSupabaseUser = useCallback(async (strict = false): Promise<AppSession | null> => {
    const { data: local } = await supabase.auth.getSession();
    const localUser = local.session?.user ?? null;
    if (!localUser) return null;

    const cached = strict ? null : readAdminCache(localUser.id);
    if (cached) setSession(cached);

    // Revalidación con el servidor de identidad: getSession() sólo lee el
    // navegador y un token revocado seguiría "entrando" en el front.
    const { data: verified, error: verifyError } = await supabase.auth.getUser();
    const user = verified?.user ?? null;
    if (!user) {
      // Sin conexión conservamos la copia local (aún dentro de su caducidad).
      if (verifyError && isOffline() && cached) return cached;
      clearAdminCache();
      try {
        await supabase.auth.signOut();
      } catch {
        /* el navegador queda limpio igual */
      }
      setSession(null);
      return null;
    }

    // El superadmin es un rol de plataforma, no un rol de empleado del local.
    // Para operar una sucursal desde el panel SaaS necesita una sesión local
    // administrativa completa, sin degradarse a garzón ni quedar anónimo.
    const { data: platformRole } = await supabase.rpc("saas_mi_rol");
    if (platformRole === "superadmin") {
      const next: AppSession = {
        kind: "admin",
        id: user.id,
        name: user.email ?? cached?.name ?? "Usuario",
        role: "admin",
        platformRole: "superadmin",
        views: DEFAULT_VIEWS.admin,
      };
      writeAdminCache(next);
      setSession(next);
      return next;
    }

    const { data: who, error: whoError } = await supabase.rpc("pos_whoami");
    const me = (Array.isArray(who) ? who[0] : who) as
      { role?: string; views?: unknown; name?: string; kind?: string } | null | undefined;

    if (me?.role) {
      const list = normalizeViews(me.views);
      const role = normalizeRole(me.role);
      // Techo del rol: vistas guardadas de más (o de un rol anterior) no valen.
      const propias = (list.length ? list : DEFAULT_VIEWS[role]).filter((v) =>
        dentroDelRol(role, v),
      );
      const next: AppSession = {
        kind: me.kind === "staff" ? "staff" : "admin",
        id: user.id,
        name: user.email ?? me.name ?? cached?.name ?? "Usuario",
        role,
        views: propias.length ? propias : DEFAULT_VIEWS[role],
      };
      if (next.kind === "admin") writeAdminCache(next);
      setSession(next);
      return next;
    }

    // La base respondió sin error pero este usuario no tiene rol: no hay
    // sesión de administrador que abrir.
    if (!whoError) {
      const { data: roles, error: rolesError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id);

      if (rolesError) return cached ?? null;

      const roleList = (roles ?? []).map((r) => normalizeRole(r.role));
      if (!roleList.length) {
        clearAdminCache();
        setSession(null);
        return null;
      }
      const role: AppRole = roleList.includes("admin") ? "admin" : normalizeRole(roleList[0]);
      const next: AppSession = {
        kind: "admin",
        id: user.id,
        name: user.email ?? cached?.name ?? "Usuario",
        role,
        views: DEFAULT_VIEWS[role],
      };
      writeAdminCache(next);
      setSession(next);
      return next;
    }

    // Falló la consulta (red caída o función no instalada): mantenemos lo
    // último confirmado, nunca inventamos permisos.
    return cached ?? null;
  }, []);

  /**
   * Revalida la sesión del empleado contra el servidor: el rol y las vistas
   * viven en la base, así que si el administrador los cambia, la copia local
   * queda vieja (el empleado seguía con los permisos anteriores).
   */
  const refreshStaffSession = useCallback(async (): Promise<AppSession | null> => {
    const token = getPosToken();
    if (!token) return null;
    const { data, error } = await supabase.rpc("pos_actor", { p_token: token });
    if (error) return readStaff();
    const row = (
      data as { staff_id: string; name: string; role: AppRole; views: string[] }[] | null
    )?.[0];
    if (!row) return readStaff();
    const rol = normalizeRole(row.role);
    const next: AppSession = {
      ...readStaff(),
      kind: "staff",
      id: row.staff_id,
      name: row.name,
      role: rol,
      views: normalizeViews(row.views).filter((v) => dentroDelRol(rol, v)),
    };
    window.localStorage.setItem(STAFF_KEY(), JSON.stringify(next));
    setSession(next);
    return next;
  }, []);

  useEffect(() => {
    let alive = true;

    // Pintado inmediato con lo que hay en el navegador: evita el parpadeo de
    // "cargando" y que una red lenta se lea como sesión cerrada.
    const staffNow = readStaff() ?? readEmergencySession();
    if (staffNow) {
      setSession(staffNow);
      setLoading(false);
    }

    (async () => {
      const resolved = await resolveSupabaseUser();
      if (!alive) return;
      if (!resolved) {
        const staff = (await refreshStaffSession()) ?? readStaff() ?? readEmergencySession();
        if (alive) setSession(staff);
      }
      setLoading(false);
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      if (event === "SIGNED_OUT") {
        setSession(readStaff());
        return;
      }
      void resolveSupabaseUser();
    });

    // Al volver a la app (o al recuperar internet) se revalida en silencio:
    // nunca borra la sesión, sólo la refresca si el servidor responde.
    const revalidate = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      // Vuelve la señal: el turno de emergencia se cierra y su token se
      // invalida. Quien estaba operando con el PIN maestro debe reingresar
      // con su PIN real (así el registro de emergencia se puede reconciliar).
      if (!isOffline() && closeEmergencyOnReconnect()) {
        setSession(null);
        if (window.location.pathname !== "/ingreso") {
          void import("sonner")
            .then(({ toast }) =>
              toast.warning("Volvió la conexión: ingresa con tu PIN real para continuar"),
            )
            .catch(() => undefined);
          window.setTimeout(() => window.location.assign("/ingreso"), 1200);
        }
        return;
      }
      if (getPosToken()) void refreshStaffSession();
      else void resolveSupabaseUser();
    };

    window.addEventListener("online", revalidate);
    document.addEventListener("visibilitychange", revalidate);
    // Refresco periódico: si el admin cambia el rol, el terminal lo toma solo.
    const timer = window.setInterval(revalidate, 60_000);
    // El turno se estira solo antes de vencer: así el vencimiento nunca cae
    // justo en medio de un corte de internet y nadie queda fuera del sistema.
    const stopRenewal = startSessionRenewal();

    return () => {
      alive = false;
      stopRenewal();
      window.clearInterval(timer);
      window.removeEventListener("online", revalidate);
      document.removeEventListener("visibilitychange", revalidate);
      sub.subscription.unsubscribe();
    };
  }, [resolveSupabaseUser, refreshStaffSession]);

  const value = useMemo<AuthValue>(
    () => ({
      session,
      loading,
      refreshAdmin: resolveSupabaseUser,
      async signInAdmin(email, password) {
        const clean = email.trim().toLowerCase();
        const { error } = await supabase.auth.signInWithPassword({ email: clean, password });
        if (error) throw new Error(dbErrorMessage(error));
        // Espera a que el rol quede resuelto antes de devolver el control: si
        // no, la vista navega con session=null y rebota al ingreso con PIN.
        const resolved = await resolveSupabaseUser();
        // El correo puede ser válido y aun así no tener permisos: en ese caso
        // cerramos la sesión para no dejar a nadie "dentro" sin permisos.
        if (!resolved || resolved.kind !== "admin" || resolved.role !== "admin") {
          await supabase.auth.signOut();
          clearAdminCache();
          setSession(null);
          logSessionEvent("ingreso_admin_rechazado", { correo: clean });
          void flushLogs();
          throw new Error(
            "Tu correo está verificado pero no tiene permisos de administrador en este local.",
          );
        }
        logSessionEvent("ingreso_admin", { correo: clean });
        void flushLogs();
        return resolved;
      },
      async resetPassword(email) {
        const clean = email.trim().toLowerCase();
        if (!clean) throw new Error("Escribe tu correo para enviarte el enlace");
        // El enlace de recuperación es sólo para administradores: la base
        // confirma que ese correo existe y tiene rol admin antes de enviarlo.
        const { data: esAdmin, error: checkError } = await supabase.rpc("pos_correo_es_admin", {
          p_email: clean,
        });
        if (checkError) throw new Error(dbErrorMessage(checkError));
        if (!esAdmin) {
          throw new Error(
            "Ese correo no corresponde a un administrador. Si eres garzón o cocina, pide a tu administrador que te cambie el PIN.",
          );
        }
        const { error } = await supabase.auth.resetPasswordForEmail(clean, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw new Error(dbErrorMessage(error));
      },

      async locateStaffRut(rut) {
        const { data, error } = await supabase.rpc("staff_rut_localizar", {
          // El RUT viaja sólo por HTTPS hasta la RPC. La canonización, el
          // dígito verificador, el HMAC y el rate-limit son responsabilidad
          // exclusiva de PostgreSQL/Vault; el navegador no decide validez.
          p_rut: rut,
        });
        if (error) throw new Error(dbErrorMessage(error));
        return ((data ?? []) as Array<{ sucursal_slug: string; sucursal_nombre: string }>).map(
          (row) => ({ slug: row.sucursal_slug, nombre: row.sucursal_nombre }),
        );
      },
      async signInPin(rut, pin, sucursalSlug) {
        const { data, error } = await supabase.rpc("staff_login", {
          // No normalizar ni validar localmente: staff_login valida RUT, PIN,
          // sucursal, estado, intentos y emite la sesión desde la base.
          p_rut: rut,
          p_pin: pin,
          p_sucursal_slug: sucursalSlug?.trim() || null,
        });
        if (error) {
          // PIN incorrecto, bloqueo por intentos o base a medio actualizar:
          // el mostrador ve un mensaje con instrucciones, no el texto de Postgres.
          const info = describeDbError(error);
          logSessionEvent("pin_rechazado", { motivo: info.tag });
          if (info.kind === "pin" || info.kind === "bloqueo") {
            void supabase.rpc("security_alert_report_login_failure");
          }
          void flushLogs();
          throw new Error(info.message);
        }
        const row = (
          data as
            | {
                token: string;
                expires_at: string;
                id: string;
                name: string;
                role: AppRole;
                views: string[];
                sucursal_slug?: string | null;
                sucursal_nombre?: string | null;
                error_code?: string | null;
              }[]
            | null
        )?.[0];
        if (row?.error_code) {
          const info = describeDbError({ message: row.error_code });
          logSessionEvent("pin_rechazado", { motivo: info.tag });
          if (info.kind === "pin" || info.kind === "bloqueo") {
            void supabase.rpc("security_alert_report_login_failure");
          }
          void flushLogs();
          throw new Error(info.message);
        }
        if (!row) {
          logSessionEvent("pin_rechazado", { intentos: 1 });
          void flushLogs();
          throw new Error("PIN incorrecto o empleado inactivo");
        }
        // El token del turno se guarda aparte: es lo que autoriza en el
        // servidor. La sesión local sólo sirve para pintar la interfaz.
        const next: AppSession = {
          kind: "staff",
          id: row.id,
          name: row.name,
          role: row.role,
          views: normalizeViews(row.views),
          sucursalSlug: row.sucursal_slug ?? null,
          sucursalNombre: row.sucursal_nombre ?? null,
        };
        if (next.sucursalSlug) {
          // URL wins over storage for tenant keys; switch it before saving the token.
          window.history.replaceState(
            window.history.state,
            "",
            entryUrl("/ingreso", next.sucursalSlug),
          );
          entrarASucursal({
            slug: next.sucursalSlug,
            nombre: next.sucursalNombre ?? next.sucursalSlug,
          });
        }
        // Save the token under the verified branch, not under a previous local.
        setPosToken(row.token, row.expires_at);
        window.localStorage.setItem(STAFF_KEY(), JSON.stringify(next));
        setSession(next);
        logSessionEvent("ingreso_pin", { persona: next.name, rol: next.role });
        void flushLogs();
        return next;
      },
      async signInEmergency(person, pin) {
        if (!isOffline()) {
          throw new Error("Hay conexión: ingresa con tu PIN normal");
        }
        if (!(await verifyEmergencyPin(pin))) {
          logSessionEvent("pin_emergencia_rechazado", { persona: person });
          throw new Error("PIN de emergencia incorrecto");
        }
        const next = openEmergencySession(person);
        setSession(next);
        logSessionEvent("ingreso_emergencia", { persona: next.name });
        return next;
      },
      async signOut() {
        const token = getPosToken();
        if (token) {
          // Cierra el turno en el servidor; si falla, igual limpiamos local.
          try {
            await supabase.rpc("staff_logout", { p_token: token });
          } catch {
            /* el turno se cierra igual en el navegador */
          }
        }
        clearPosToken();
        clearEmergencySession();
        window.localStorage.removeItem(STAFF_KEY());
        window.localStorage.removeItem(ADMIN_KEY());
        clearPosCache();
        logSessionEvent("salida", { persona: session?.name ?? null });
        await flushLogs();
        await supabase.auth.signOut();
        setSession(null);
      },
    }),
    [session, loading, resolveSupabaseUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return ctx;
}
