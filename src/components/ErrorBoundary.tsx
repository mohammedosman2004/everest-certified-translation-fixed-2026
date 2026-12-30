import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let parsedMessage = error?.message || 'Unexpected error occurred.';
    try {
      const json = JSON.parse(parsedMessage);
      if (json?.error && json?.operationType) {
        parsedMessage = `Database permission or sync notice (${json.operationType}): ${json.error}`;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message: parsedMessage };
  }

  componentDidCatch(error: Error) {
    console.error('EVEREST UI ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl p-8 shadow-sm text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 mx-auto flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-[#0B2D4D]">حدث خطأ غير متوقع / Application Notice</h2>
            <p className="text-sm text-slate-600 leading-relaxed break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-sm font-semibold hover:bg-[#071E35] transition"
            >
              <RefreshCw className="w-4 h-4" />
              إعادة تحميل الصفحة / Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
