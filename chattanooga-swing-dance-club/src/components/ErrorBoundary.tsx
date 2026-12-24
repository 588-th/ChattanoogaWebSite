import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Произошла непредвиденная ошибка.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FAF8F4] px-4 py-16 text-[#1A1714]">
          <div className="max-w-md rounded-2xl border border-[#E5DFD5] bg-white p-8">
            <p className="text-xs font-semibold text-[#B86005]">Chattanooga Swing Dance Club</p>
            <h1 className="mt-2 font-display text-2xl font-bold">Не удалось загрузить страницу</h1>
            <p className="mt-3 text-sm leading-relaxed text-[#57544F]">
              Возникла ошибка при работе с данными. Попробуйте обновить страницу.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex min-h-11 items-center justify-center rounded-lg bg-[#E37A09] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#B86005]"
            >
              Обновить страницу
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
