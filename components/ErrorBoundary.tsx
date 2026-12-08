'use client';

import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { Icon } from './Icon';

interface Props {
  children: ReactNode;
  /** Nombre de la sección protegida, usado en el fallback. */
  label?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Error capturado por ErrorBoundary:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const label = this.props.label ?? 'esta sección';

      return (
        <div
          role="alert"
          className="rounded-2xl border border-danger/40 bg-surface p-6 text-center shadow-soft"
        >
          <Icon name="cancel" size={28} className="mx-auto mb-3 text-danger" />
          <h3 className="text-base font-bold text-ink">No pudimos mostrar {label}</h3>
          <p className="mx-auto mt-1 max-w-md break-words text-xs text-muted">
            El resto de la aplicación sigue funcionando. Podés reintentar o recargar la página.
          </p>
          {this.state.error?.message && (
            <p className="mx-auto mt-2 max-w-md break-words rounded-lg bg-surface-2 px-3 py-2 font-mono text-[0.68rem] text-muted">
              {this.state.error.message}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={this.handleReset}
              className="min-h-[38px] cursor-pointer rounded-xl bg-accent px-4 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110"
            >
              Reintentar
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[38px] cursor-pointer rounded-xl border border-line bg-surface-2 px-4 text-xs font-bold text-muted transition-colors hover:text-ink"
            >
              Recargar página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
