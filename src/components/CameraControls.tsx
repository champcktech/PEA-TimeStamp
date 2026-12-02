import React from 'react';
import {
  Grid,
  Zap,
  ZapOff,
  SwitchCamera,
  Settings,
  Volume2,
  VolumeX,
  FileText,
  Image as ImageIcon,
  Play,
  Square,
  Sparkles,
  Minus,
  Plus,
} from 'lucide-react';

interface BackLensOption {
  deviceId: string;
  label: string;
  shortLabel: string;
}

interface CameraControlsProps {
  mode: 'photo' | 'video';
  setMode: (mode: 'photo' | 'video') => void;
  onCapturePhoto: () => void;
  onStartVideoRecord: () => void;
  onStopVideoRecord: () => void;
  isRecording: boolean;
  recordDurationSec: number;
  onSwitchCamera: () => void;
  hasMultipleCameras: boolean;
  facingMode?: 'environment' | 'user';
  backLenses?: BackLensOption[];
  activeBackDeviceId?: string | null;
  onSelectBackLens?: (deviceId: string) => void;
  showGrid: boolean;
  setShowGrid: React.Dispatch<React.SetStateAction<boolean>>;
  torchEnabled: boolean;
  onToggleTorch: () => void;
  isTorchSupported: boolean;
  isMuted: boolean;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onOpenGallery: () => void;
  onOpenQuickNotes: () => void;
  galleryCount: number;
  lastMediaThumbnail: string | null;
  gpsAccuracy: number | null;
  currentProject: string;
  poleId?: string;
  zoomLevel: number;
  setZoomLevel: (z: number | ((prev: number) => number)) => void;
  minZoom?: number;
  maxZoom?: number;
}

export const CameraControls: React.FC<CameraControlsProps> = ({
  mode,
  setMode,
  onCapturePhoto,
  onStartVideoRecord,
  onStopVideoRecord,
  isRecording,
  recordDurationSec,
  onSwitchCamera,
  hasMultipleCameras,
  facingMode = 'environment',
  backLenses = [],
  activeBackDeviceId = null,
  onSelectBackLens,
  showGrid,
  setShowGrid,
  torchEnabled,
  onToggleTorch,
  isTorchSupported,
  isMuted,
  onToggleMute,
  onOpenSettings,
  onOpenGallery,
  onOpenQuickNotes,
  galleryCount,
  lastMediaThumbnail,
  gpsAccuracy,
  currentProject,
  poleId,
  zoomLevel,
  setZoomLevel,
  minZoom = 1,
  maxZoom = 6,
}) => {
  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <>
      {/* Top App Bar with safe-area padding for mobile notch/Dynamic Island */}
      <header
        style={{
          paddingTop: 'max(0.55rem, env(safe-area-inset-top, 0px))',
          paddingLeft: 'max(0.5rem, env(safe-area-inset-left, 0px))',
          paddingRight: 'max(0.5rem, env(safe-area-inset-right, 0px))',
        }}
        className="absolute top-0 left-0 right-0 z-30 flex items-center justify-between gap-1 pb-2 bg-gradient-to-b from-black/90 via-black/55 to-transparent"
      >
        {/* Left slot: PEA Emblem, Electrical Survey Tag & GPS Accuracy badge */}
        <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
          <div className="flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded-lg bg-purple-950/85 border border-purple-500/50 shadow-sm shrink-0">
            <img
              src="/pea-logo.png"
              alt="PEA Logo"
              className="w-4 h-4 sm:w-5 sm:h-5 rounded-full object-cover ring-1 ring-amber-400"
            />
            <span className="hidden min-[380px]:inline text-[10px] sm:text-[11px] font-bold text-white tracking-tight">PEA</span>
          </div>

          {/* Electrical Survey Pro badge & Active Pole ID */}
          <button
            onClick={onOpenQuickNotes}
            className="px-2 sm:px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-300 font-bold text-xs flex items-center gap-1 shadow-sm transition-colors min-w-0 max-w-[104px] sm:max-w-[160px]"
            title="กดเพื่อแก้ไขรหัสเสาและข้อมูลงานสำรวจไฟฟ้า"
          >
            <Zap className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-amber-400 text-amber-400 shrink-0" />
            <span className="text-[10px] sm:text-[11px] font-bold tracking-tight truncate">
              {poleId ? `เสา ${poleId}` : 'สำรวจไฟฟ้า'}
            </span>
          </button>

          {/* GPS Accuracy status badge */}
          <div className="text-[10px] sm:text-[11px] font-mono-numbers px-1.5 sm:px-2 py-1 rounded-md bg-slate-900/85 border border-slate-700/60 text-slate-200 flex items-center gap-1 shadow-sm shrink-0">
            <span className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full ${gpsAccuracy !== null && gpsAccuracy <= 10 ? 'bg-emerald-400' : 'bg-amber-400'} animate-pulse`} />
            <span>{gpsAccuracy !== null ? `±${Math.round(gpsAccuracy)}m` : 'GPS...'}</span>
          </div>
        </div>

        {/* Right slot: Quick mobile camera toggles */}
        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          {/* Torch toggle */}
          {isTorchSupported && (
            <button
              onClick={onToggleTorch}
              className={`w-9 h-9 sm:w-11 sm:h-11 flex items-center justify-center rounded-full transition-colors ${
                torchEnabled ? 'text-amber-400 bg-amber-500/25' : 'text-white/85 hover:text-white'
              }`}
              title="เปิด/ปิด ไฟฉาย"
            >
              {torchEnabled ? <Zap className="w-4 h-4 sm:w-5 sm:h-5 fill-amber-400 text-amber-400" /> : <ZapOff className="w-4 h-4 sm:w-5 sm:h-5" />}
            </button>
          )}

          {/* Grid toggle */}
          <button
            onClick={() => setShowGrid((prev) => !prev)}
            className={`w-9 h-9 sm:w-11 sm:h-11 flex items-center justify-center rounded-full transition-colors ${
              showGrid ? 'text-amber-400 bg-white/15' : 'text-white/85 hover:text-white'
            }`}
            title="เส้นตาราง 3x3"
          >
            <Grid className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          {/* Sound toggle */}
          <button
            onClick={onToggleMute}
            className="w-9 h-9 sm:w-11 sm:h-11 flex items-center justify-center rounded-full text-white/85 hover:text-white transition-colors"
            title="เปิด/ปิด เสียงชัตเตอร์"
          >
            {isMuted ? <VolumeX className="w-4 h-4 sm:w-5 sm:h-5 text-slate-400" /> : <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />}
          </button>

          {/* Camera switcher (Rear / Front) */}
          {hasMultipleCameras && (
            <button
              onClick={onSwitchCamera}
              className="w-9 h-9 sm:w-11 sm:h-11 flex items-center justify-center rounded-full text-white/85 hover:text-white transition-colors active:rotate-180 duration-300"
              title="สลับกล้องหน้า/หลัง"
            >
              <SwitchCamera className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          )}

          {/* Settings modal trigger */}
          <button
            onClick={onOpenSettings}
            className="w-9 h-9 sm:w-11 sm:h-11 flex items-center justify-center rounded-full text-white/85 hover:text-white transition-colors"
            title="ตั้งค่ารูปแบบ TimeMark"
          >
            <Settings className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>
      </header>

      {/* Bottom Control Zone with compact mobile safe-area padding */}
      <footer
        style={{
          paddingBottom: 'max(0.65rem, env(safe-area-inset-bottom, 0px))',
          paddingLeft: 'max(0.75rem, env(safe-area-inset-left, 0px))',
          paddingRight: 'max(0.75rem, env(safe-area-inset-right, 0px))',
        }}
        className="absolute bottom-0 left-0 right-0 z-30 flex flex-col items-center pt-1.5 max-sm:landscape:pt-1 bg-gradient-to-t from-black via-black/85 to-transparent select-none"
      >
        {/* Physical Rear Lens Selector (shown when smartphone exposes multiple back lenses) + Zoom Presets */}
        <div className="flex items-center justify-center flex-wrap gap-1.5 mb-1.5 max-sm:landscape:mb-1 max-w-full">
          {facingMode === 'environment' && backLenses.length > 1 && onSelectBackLens && !isRecording && (
            <div className="flex items-center gap-0.5 px-1.5 py-0.5 bg-black/75 backdrop-blur-md rounded-full border border-white/20 shadow-lg pointer-events-auto">
              {backLenses.slice(0, 3).map((lens, idx) => {
                const isSelected = activeBackDeviceId === lens.deviceId;
                return (
                  <button
                    key={lens.deviceId}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectBackLens(lens.deviceId);
                    }}
                    className={`min-w-[32px] h-6 px-2 rounded-full text-[11px] font-bold transition-all ${
                      isSelected
                        ? 'bg-emerald-400 text-slate-950 shadow'
                        : 'text-white/80 hover:text-white hover:bg-white/10'
                    }`}
                    title={lens.label}
                  >
                    {lens.shortLabel || `L${idx + 1}`}
                  </button>
                );
              })}
            </div>
          )}

          {/* Smartphone Zoom Presets Bar */}
          <div className="flex items-center gap-0.5 px-1.5 py-0.5 sm:px-2 sm:py-0.5 bg-black/75 backdrop-blur-md rounded-full border border-white/20 shadow-xl pointer-events-auto">
            {/* Zoom Out Button (-0.2x) */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setZoomLevel((prev) => Math.max(minZoom, Math.round((prev - 0.2) * 10) / 10));
              }}
              className="w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 active:scale-95 transition-all text-xs"
              title="ลดระยะซูม (-0.2x)"
            >
              <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </button>

            {/* Quick Zoom Presets: optional ultra-wide + 1x, 2x, 3x, 5x */}
            {(() => {
              const presets = minZoom < 1 ? [minZoom, 1, 2, 3, 5] : [1, 2, 3, 5];
              return (
                <>
                  <div className="flex items-center gap-0.5">
                    {presets.map((z) => {
                      const isActive = Math.abs(zoomLevel - z) < 0.12;
                      return (
                        <button
                          key={z}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setZoomLevel(z);
                          }}
                          className={`min-w-[30px] sm:min-w-[34px] h-6 sm:h-7 px-1.5 sm:px-2 rounded-full flex items-center justify-center text-[11px] sm:text-xs font-bold transition-all ${
                            isActive
                              ? 'bg-amber-400 text-slate-950 shadow-md scale-105 font-extrabold ring-1 ring-amber-300'
                              : 'text-white/80 hover:text-white hover:bg-white/10'
                          }`}
                          title={`ซูม ${z} เท่า`}
                        >
                          {z}×
                        </button>
                      );
                    })}
                  </div>

                  {/* Current non-preset zoom indicator */}
                  {!presets.some((z) => Math.abs(zoomLevel - z) < 0.12) && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-extrabold font-mono-numbers shadow-sm animate-in fade-in">
                      {zoomLevel.toFixed(1)}×
                    </span>
                  )}
                </>
              );
            })()}

            {/* Zoom In Button (+0.2x) */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setZoomLevel((prev) => Math.min(maxZoom, Math.round((prev + 0.2) * 10) / 10));
              }}
              className="w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 active:scale-95 transition-all text-xs"
              title="เพิ่มระยะซูม (+0.2x)"
            >
              <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>
        </div>

        {/* Mode Selector Tabs (Photo vs Video) */}
        {!isRecording && (
          <div className="flex items-center gap-1 mb-1.5 sm:mb-2.5 max-sm:landscape:mb-1 p-0.5 bg-black/65 backdrop-blur-md rounded-full border border-white/15 shadow-lg">
            <button
              onClick={() => setMode('photo')}
              className={`min-h-[30px] sm:min-h-[34px] px-3 sm:px-4 py-1 rounded-full text-[11px] sm:text-xs font-bold tracking-wide transition-all whitespace-nowrap ${
                mode === 'photo'
                  ? 'bg-amber-400 text-slate-950 shadow-md scale-102'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              รูปภาพ (PHOTO)
            </button>
            <button
              onClick={() => setMode('video')}
              className={`min-h-[30px] sm:min-h-[34px] px-3 sm:px-4 py-1 rounded-full text-[11px] sm:text-xs font-bold tracking-wide transition-all whitespace-nowrap ${
                mode === 'video'
                  ? 'bg-red-500 text-white shadow-md scale-102'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              วิดีโอ (VIDEO)
            </button>
          </div>
        )}

        {/* Smartphone Thumb Shutter & Action Bar */}
        <div className="w-full max-w-sm flex items-center justify-between px-2">
          {/* Gallery Button (Left Thumb) */}
          <button
            onClick={onOpenGallery}
            className="relative min-w-[48px] min-h-[48px] w-12 h-12 sm:w-13 sm:h-13 rounded-2xl bg-slate-900/95 border-2 border-slate-700/80 overflow-hidden flex items-center justify-center active:scale-95 transition-transform shadow-lg"
            title="ดูแกลเลอรีภาพและวิดีโอ"
          >
            {lastMediaThumbnail ? (
              <img
                src={lastMediaThumbnail}
                alt="Last captured"
                className="w-full h-full object-cover"
              />
            ) : (
              <ImageIcon className="w-5 h-5 text-slate-400" />
            )}
            {galleryCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-amber-400 text-slate-950 text-[10px] font-bold px-1.5 py-0.2 rounded-full min-w-[18px] text-center shadow-md">
                {galleryCount}
              </span>
            )}
          </button>

          {/* Primary Mobile Shutter Button (Center Thumb) */}
          <div className="flex items-center justify-center">
            {mode === 'photo' ? (
              <button
                onClick={onCapturePhoto}
                className="group relative w-[66px] h-[66px] sm:w-[74px] sm:h-[74px] max-sm:landscape:w-14 max-sm:landscape:h-14 rounded-full border-4 border-white/95 p-1.5 flex items-center justify-center active:scale-90 transition-transform cursor-pointer shadow-2xl hover:border-amber-400"
                title="กดถ่ายภาพประทับเวลา (Shutter)"
              >
                <div className="w-full h-full rounded-full bg-white group-hover:bg-amber-400 transition-colors shadow-inner flex items-center justify-center ring-2 ring-amber-400/30" />
              </button>
            ) : isRecording ? (
              <button
                onClick={onStopVideoRecord}
                className="relative w-[66px] h-[66px] sm:w-[74px] sm:h-[74px] max-sm:landscape:w-14 max-sm:landscape:h-14 rounded-full border-4 border-red-500 p-1.5 flex items-center justify-center active:scale-95 transition-transform cursor-pointer shadow-xl shadow-red-950/70"
                title="หยุดบันทึกวิดีโอ"
              >
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-md bg-red-500 flex items-center justify-center shadow">
                  <Square className="w-5 h-5 text-white fill-white" />
                </div>
              </button>
            ) : (
              <button
                onClick={onStartVideoRecord}
                className="group relative w-[66px] h-[66px] sm:w-[74px] sm:h-[74px] max-sm:landscape:w-14 max-sm:landscape:h-14 rounded-full border-4 border-red-500/90 p-1.5 flex items-center justify-center active:scale-90 transition-transform cursor-pointer shadow-2xl hover:border-red-400"
                title="เริ่มบันทึกวิดีโอประทับเวลา"
              >
                <div className="w-full h-full rounded-full bg-red-500 group-hover:bg-red-400 transition-colors flex items-center justify-center shadow-inner">
                  <Play className="w-7 h-7 text-white fill-white ml-0.5" />
                </div>
              </button>
            )}
          </div>

          {/* Electrical Pole Asset & Field Sheet Trigger (Right Thumb) */}
          <button
            onClick={onOpenQuickNotes}
            className="min-w-[48px] min-h-[48px] w-12 h-12 sm:w-13 sm:h-13 rounded-2xl bg-slate-900/95 border-2 border-amber-500/70 flex flex-col items-center justify-center text-slate-200 active:scale-95 transition-transform shadow-lg shadow-amber-950/40"
            title="ข้อมูลสำรวจไฟฟ้า / รหัสเสา"
          >
            <Zap className="w-5 h-5 text-amber-400 fill-amber-400/40" />
            <span className="text-[9px] text-amber-300 font-bold truncate max-w-[44px] mt-0.5">
              {poleId || 'ระบุเสา'}
            </span>
          </button>
        </div>
      </footer>
    </>
  );
};
