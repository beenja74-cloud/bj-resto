import { Component, type ErrorInfo, type ReactNode } from "react";
import { flushLogs } from "@/lib/logs";
import { reportViewError, viewLabel } from "@/lib/error-engine";
import { readLastSafeRoute } from "@/lib/route-memory";

interface Props {
  /** Vista o ruta que se protege; queda en el registro. */
  view: string;
  children: ReactNode;
}

interface State {
  error: unknown;
  retries: number;
  lastRoute: string | null;
}

const MAX_RETRIES = 2;

/**
 * Protege una sola vista: si la pantalla se cae al dibujarse, el menú, la
 * barra y el turno siguen funcionando, el error queda registrado con su vista
 * (y el servidor agrega sucursal, persona y rol), y se puede reintentar.
 */
export class ViewErrorBoundary extends Component<Props, State> {
  override state: State = { error: null, retries: 0, lastRoute: null };

  override componentDidMount() {
    this.setState({ lastRoute: readLastSafeRoute() });
  }

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error ?? new Error("Error desconocido") };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    reportViewError(this.props.view, error, info.componentStack ?? null);
    void flushLogs(true);
  }

  override componentDidUpdate(prev: Props) {
    // Cambiar de sección limpia el error: la vista nueva parte de cero.
    if (prev.view !== this.props.view && this.state.error) {
      this.setState({ error: null, retries: 0, lastRoute: readLastSafeRoute() });
    }
  }

  retry = () => {
    this.setState((s) => ({ error: null, retries: s.retries + 1 }));
  };

  override render() {
    if (!this.state.error) return this.props.children;
    const canRetry = this.state.retries < MAX_RETRIES;
    return (
      <div className="grid flex-1 place-items-center p-6">
        <div
          role="alert"
          className="w-full max-w-md rounded-2xl border-2 border-ink bg-card p-6 text-center shadow-[4px_4px_0_0_var(--color-ink)]"
        >
          <div className="mx-auto grid size-12 place-items-center rounded-xl border-2 border-ink bg-coral/30 font-display text-lg font-bold">
            !
          </div>
          <h2 className="mt-4 font-display text-xl font-bold">
            {viewLabel(this.props.view)} no cargó bien
          </h2>
          <p className="mt-2 text-sm text-ink/60">
            El resto del sistema sigue funcionando. Ya quedó registrado para revisarlo; puedes
            reintentar o cambiar de sección desde el menú.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              disabled={!canRetry}
              onClick={this.retry}
              className="rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-bold shadow-[3px_3px_0_0_var(--color-ink)] disabled:opacity-50"
            >
              {canRetry ? "Reintentar" : "Reintentos agotados"}
            </button>
            {this.state.lastRoute ? (
              <a
                href={this.state.lastRoute}
                className="rounded-xl border-2 border-ink bg-butter px-4 py-2 text-sm font-semibold"
              >
                Última sección
              </a>
            ) : null}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl border-2 border-ink bg-card px-4 py-2 text-sm font-semibold"
            >
              Recargar
            </button>
          </div>
        </div>
      </div>
    );
  }
}
