import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error?.message || 'Nieoczekiwany błąd aplikacji.' };
  }

  componentDidCatch(error: Error) {
    console.error('Kinetik ErrorBoundary:', error);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      let displayDetail = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        if (parsed.error) {
          displayDetail = `${parsed.error}${parsed.path ? ` (${parsed.operationType} · ${parsed.path})` : ''}`;
        }
      } catch {
        // plain string message
      }

      return (
        <div className="min-h-dvh flex items-center justify-center p-6 bg-[#F5F5F7] dark:bg-[#000000] text-[#111113] dark:text-[#F5F5F7]">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-6 space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold tracking-tight">Wystąpił problem z danymi</h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed break-words">
                {displayDetail}
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleReset}
              className="w-full min-h-[44px] rounded-2xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Spróbuj ponownie
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
