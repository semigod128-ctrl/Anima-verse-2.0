import React from 'react';
import { RefreshCw, Home } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string;
  variant?: 'page' | 'section';
  onReturnHome?: () => void;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, State> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error?.message || 'Unexpected application error.' };
  }

  componentDidCatch(error: Error) {
    console.error('AnimeVerse ErrorBoundary:', error);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  handleHome = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (this.props.onReturnHome) {
      this.props.onReturnHome();
    } else {
      window.location.hash = '#/home';
    }
  };

  render() {
    if (this.state.hasError) {
      const isSection = this.props.variant === 'section';
      return (
        <div
          className={
            isSection
              ? 'max-w-7xl mx-auto px-4 sm:px-6 py-16 flex items-center justify-center'
              : 'min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100'
          }
        >
          <div className="max-w-md w-full p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <h2 className="text-xl font-bold font-display text-slate-900 dark:text-white">
              {isSection ? 'This section ran into an issue' : 'Something went wrong'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 break-words leading-relaxed">
              {this.state.errorMessage.slice(0, 260)}
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleRetry}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Try Again</span>
              </button>
              <button
                type="button"
                onClick={this.handleHome}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Return Home</span>
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
