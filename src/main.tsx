import React from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    __APP_MOUNTED__?: boolean;
    __peaClearCacheAndReload?: () => Promise<void>;
  }
}

window.__APP_MOUNTED__ = true;
try {
  sessionStorage.removeItem('__pea_auto_recovered');
} catch {}

// Register PWA Service Worker with automatic update checks
try {
  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        setInterval(() => {
          registration.update().catch(() => {});
        }, 60 * 1000);
      }
    },
    onRegisterError(error) {
      console.warn('SW registration error:', error);
    },
  });
} catch (err) {
  console.warn('PWA registerSW skipped:', err);
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unknown error' };
  }

  componentDidCatch(error: Error) {
    console.error('App render error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-slate-950 text-slate-100 flex items-center justify-center p-6 text-center">
          <div className="max-w-sm w-full bg-slate-900 border border-slate-700 rounded-2xl p-6 shadow-2xl">
            <h2 className="text-base font-bold text-amber-400 mb-2">เกิดข้อผิดพลาดในการเปิดแอป</h2>
            <p className="text-xs text-slate-300 mb-4 leading-relaxed">
              กรุณากดปุ่มด้านล่างเพื่อล้างแคชและเปิดแอปใหม่อีกครั้ง
            </p>
            {this.state.message && (
              <p className="text-[11px] text-slate-400 bg-slate-950 rounded-lg p-2 mb-4 break-words">
                {this.state.message}
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                if (typeof window.__peaClearCacheAndReload === 'function') {
                  window.__peaClearCacheAndReload();
                } else {
                  window.location.reload();
                }
              }}
              className="w-full min-h-[46px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm"
            >
              ล้างแคชและเปิดแอปใหม่
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
