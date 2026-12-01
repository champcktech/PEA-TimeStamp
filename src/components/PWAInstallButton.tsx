import React, { useState } from 'react';
import { Smartphone, Download, Share, PlusSquare, X, WifiOff } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'card' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  // Android / Chrome / Edge native install prompt
  if (isInstallable) {
    if (variant === 'compact') {
      return (
        <button
          type="button"
          onClick={install}
          className="h-9 sm:h-10 px-2.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[11px] flex items-center gap-1 shadow-md active:scale-95 transition-all shrink-0"
          title="ติดตั้งแอปลงหน้าจอมือถือ"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden xs:inline">ติดตั้งแอป</span>
        </button>
      );
    }

    return (
      <div className="p-3.5 rounded-2xl bg-gradient-to-r from-purple-950/70 to-slate-900 border border-amber-500/40 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-amber-400" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-white">ติดตั้งแอปลงสมาร์ทโฟน</div>
            <div className="text-[11px] text-slate-400 truncate">
              เปิดใช้งานเต็มจอได้ทันทีแม้ไม่มีอินเทอร์เน็ต
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={install}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 shrink-0 shadow transition-colors"
        >
          <Download className="w-4 h-4" />
          <span>ติดตั้ง</span>
        </button>
      </div>
    );
  }

  // iOS Safari guide trigger (WebKit doesn't fire beforeinstallprompt)
  if (isIOS) {
    return (
      <>
        {variant === 'compact' ? (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="h-9 sm:h-10 px-2.5 rounded-full bg-white/15 hover:bg-white/25 text-amber-300 font-bold text-[11px] flex items-center gap-1 border border-amber-400/40 active:scale-95 transition-all shrink-0"
            title="วิธีเพิ่มแอปลงหน้าจอ iPhone / iPad"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">เพิ่มลงจอ</span>
          </button>
        ) : (
          <div className="p-3.5 rounded-2xl bg-gradient-to-r from-purple-950/70 to-slate-900 border border-amber-500/40 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5 text-amber-400" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">ติดตั้งบน iPhone / iPad</div>
                <div className="text-[11px] text-slate-400">
                  เพิ่มลงหน้าจอโฮมเพื่อใช้งานกล้องแบบเต็มหน้าจอ
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowIOSGuide(true)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shrink-0 shadow transition-colors"
            >
              ดูวิธีทำ
            </button>
          </div>
        )}

        {showIOSGuide && (
          <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4">
            <div className="w-full max-w-sm rounded-t-3xl sm:rounded-2xl bg-slate-900 border border-slate-700 p-5 shadow-2xl text-slate-100 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))]">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-amber-400" />
                  ติดตั้งบน iPhone / iPad (Safari)
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-3 text-xs text-slate-300">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-amber-400/20 text-amber-300 font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span className="leading-relaxed">
                    กดปุ่ม <strong className="text-white inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 text-sky-400 inline" /> แชร์ (Share)</strong> ที่แถบด้านล่างของ Safari
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-amber-400/20 text-amber-300 font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span className="leading-relaxed">
                    เลื่อนลงแล้วเลือก <strong className="text-white inline-flex items-center gap-1"><PlusSquare className="w-3.5 h-3.5 text-amber-400 inline" /> เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</strong>
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-amber-400/20 text-amber-300 font-bold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span className="leading-relaxed">
                    กด <strong className="text-amber-300">เพิ่ม (Add)</strong> แล้วเปิดแอปจากไอคอน PEATimeStamp ได้ทันที
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-amber-400 text-slate-950 font-bold text-xs hover:bg-amber-300 transition-colors"
              >
                เข้าใจแล้ว
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed top-14 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 rounded-full bg-amber-500/95 px-3 py-1 text-[11px] font-bold text-slate-950 shadow-lg pointer-events-none">
      <WifiOff className="w-3.5 h-3.5" />
      <span>โหมดออฟไลน์ — ยังถ่ายภาพและประทับพิกัด GPS ได้ปกติ</span>
    </div>
  );
};
