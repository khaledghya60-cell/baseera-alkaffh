import React from 'react';
import { RefreshCw } from 'lucide-react';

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
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error) {
    console.error('UI ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#0D0C0A] text-[#F3EFE6] flex items-center justify-center p-6"
        >
          <div className="w-full max-w-md bg-[#161411] border border-[#2A251D] rounded-2xl p-6 text-center space-y-4">
            <h1 className="font-display text-2xl font-bold text-[#D4A853]">حدث خلل غير متوقع</h1>
            <p className="text-sm text-[#A39A8A] leading-relaxed">
              نعتذر عن هذا الانقطاع المؤقت. يمكنك إعادة تحميل التطبيق للمتابعة بأمان.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="w-full min-h-[46px] rounded-xl bg-[#D4A853] text-[#0D0C0A] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#E1BA6D] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              إعادة تحميل التطبيق
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
