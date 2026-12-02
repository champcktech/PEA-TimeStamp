import React, { useState, useRef, useEffect } from 'react';
import { StampData, StampSettings } from '../types/camera';
import { formatStampDateTime } from '../utils/stampRenderer';
import { formatCoordinates, formatHeading } from '../utils/geo';
import { MapPin, Navigation, Mountain, Sun, Camera, RefreshCw } from 'lucide-react';

interface CameraViewfinderProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  showGrid: boolean;
  isMirrored: boolean;
  stampData: StampData;
  stampSettings: StampSettings;
  isRecording: boolean;
  recordDurationSec: number;
  isShutterFlashing: boolean;
  zoomLevel: number;
  setZoomLevel: (z: number | ((prev: number) => number)) => void;
  minZoom?: number;
  maxZoom?: number;
  orientationAngle: number;
  hardwareZoomApplied?: boolean;
  cameraStatus?: 'loading' | 'ready' | 'error';
  cameraErrorMsg?: string | null;
  onRetryCamera?: () => void;
  onUserInteraction?: () => void;
}

export const CameraViewfinder: React.FC<CameraViewfinderProps> = ({
  videoRef,
  showGrid,
  isMirrored,
  stampData,
  stampSettings,
  isRecording,
  recordDurationSec,
  isShutterFlashing,
  zoomLevel,
  setZoomLevel,
  minZoom = 1,
  maxZoom = 6,
  orientationAngle,
  hardwareZoomApplied = false,
  cameraStatus = 'ready',
  cameraErrorMsg = null,
  onRetryCamera,
  onUserInteraction,
}) => {
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);
  const [isZooming, setIsZooming] = useState(false);
  const [streamDims, setStreamDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const stageRef = useRef<HTMLDivElement | null>(null);
  const touchDistanceRef = useRef<number | null>(null);
  const zoomFadeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapTimeRef = useRef<number>(0);

  // Measure available viewfinder stage between top header & bottom controls
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const updateSize = () => {
      setStageSize({ w: el.clientWidth, h: el.clientHeight });
    };
    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Track intrinsic stream resolution whenever metadata or playback updates
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    const handleMeta = () => {
      if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
        setStreamDims((prev) =>
          prev.w === videoEl.videoWidth && prev.h === videoEl.videoHeight
            ? prev
            : { w: videoEl.videoWidth, h: videoEl.videoHeight }
        );
      }
    };
    handleMeta();
    videoEl.addEventListener('loadedmetadata', handleMeta);
    videoEl.addEventListener('loadeddata', handleMeta);
    videoEl.addEventListener('playing', handleMeta);
    videoEl.addEventListener('resize', handleMeta);
    return () => {
      videoEl.removeEventListener('loadedmetadata', handleMeta);
      videoEl.removeEventListener('loadeddata', handleMeta);
      videoEl.removeEventListener('playing', handleMeta);
      videoEl.removeEventListener('resize', handleMeta);
    };
  }, [videoRef, cameraStatus]);

  const triggerZoomHUD = () => {
    setIsZooming(true);
    if (zoomFadeTimeoutRef.current) clearTimeout(zoomFadeTimeoutRef.current);
    zoomFadeTimeoutRef.current = setTimeout(() => {
      setIsZooming(false);
    }, 1200);
  };

  const handleTapToFocus = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setFocusPoint({ x, y });

    setTimeout(() => {
      setFocusPoint(null);
    }, 1500);
  };

  // Double tap to toggle 1x and 2x zoom, or single tap to focus
  const handleClickOrTap = (e: React.MouseEvent<HTMLDivElement>) => {
    onUserInteraction?.();
    const now = Date.now();
    if (now - lastTapTimeRef.current < 280) {
      setZoomLevel((prev) => (prev > 1.2 ? 1 : 2));
      triggerZoomHUD();
      lastTapTimeRef.current = 0;
      return;
    }
    lastTapTimeRef.current = now;
    handleTapToFocus(e);
  };

  // Smartphone Pinch-to-Zoom handlers
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    onUserInteraction?.();
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      touchDistanceRef.current = Math.hypot(dx, dy);
      triggerZoomHUD();
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && touchDistanceRef.current !== null) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const newDistance = Math.hypot(dx, dy);
      const ratio = newDistance / touchDistanceRef.current;
      touchDistanceRef.current = newDistance;

      setZoomLevel((prev) => {
        const next = Math.max(minZoom, Math.min(maxZoom, prev * (ratio > 1 ? 1.05 : 0.95)));
        return Math.round(next * 10) / 10;
      });
      triggerZoomHUD();
    }
  };

  const handleTouchEnd = () => {
    touchDistanceRef.current = null;
  };

  // Compute uncropped WYSIWYG frame dimensions matching true 1x sensor FOV
  const isPortraitStage = stageSize.h >= stageSize.w;
  const streamAspect = streamDims.w > 0 && streamDims.h > 0 ? streamDims.w / streamDims.h : 0;
  let targetAspect: number;
  if (isPortraitStage) {
    // If stream is already portrait (3:4 or 9:16), match it exactly so 0% is cropped;
    // otherwise frame a clean 3:4 portrait window rather than extreme 9:20 zoom crop.
    targetAspect = streamAspect > 0 && streamAspect < 1 ? streamAspect : 3 / 4;
  } else {
    // In landscape, match native landscape stream aspect (4:3 or 16:9) for 0% crop
    targetAspect = streamAspect >= 1 ? streamAspect : 4 / 3;
  }

  let frameWidth: number | undefined;
  let frameHeight: number | undefined;
  if (stageSize.w > 0 && stageSize.h > 0) {
    const stageAspect = stageSize.w / stageSize.h;
    if (stageAspect > targetAspect) {
      frameHeight = stageSize.h;
      frameWidth = Math.round(stageSize.h * targetAspect);
    } else {
      frameWidth = stageSize.w;
      frameHeight = Math.round(stageSize.w / targetAspect);
    }
  }

  const { timeStr, dateStr } = formatStampDateTime(stampData.timestamp, stampSettings.dateStyle);
  const coordStr = formatCoordinates(stampData.latitude, stampData.longitude, stampSettings.coordFormat);
  const headingStr = formatHeading(stampData.heading);

  // Position class for live overlay inside the camera frame (matches saved photo position 1:1)
  const getPositionClasses = () => {
    switch (stampSettings.position) {
      case 'bottom-right':
        return 'bottom-3 right-3 sm:bottom-4 sm:right-4 text-right items-end';
      case 'top-left':
        return 'top-3 left-3 sm:top-4 sm:left-4 text-left items-start';
      case 'top-right':
        return 'top-3 right-3 sm:top-4 sm:right-4 text-right items-end';
      case 'bottom-full':
        return 'bottom-0 left-0 right-0 rounded-none w-full border-x-0 border-b-0';
      case 'bottom-left':
      default:
        return 'bottom-3 left-3 sm:bottom-4 sm:left-4 text-left items-start';
    }
  };

  // Transform origin based on position so scaling behaves naturally
  const getTransformOrigin = () => {
    switch (stampSettings.position) {
      case 'bottom-right':
        return 'bottom right';
      case 'top-left':
        return 'top left';
      case 'top-right':
        return 'top right';
      case 'bottom-full':
        return 'bottom center';
      case 'bottom-left':
      default:
        return 'bottom left';
    }
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const scaleVal = stampSettings.fontSizeScale ?? 1.25;
  const computedMaxWidth =
    stampSettings.position === 'bottom-full'
      ? '100%'
      : `${Math.min(92, Math.max(50, Math.round(92 / Math.max(1, scaleVal))))}%`;

  return (
    <div
      ref={stageRef}
      data-orientation={orientationAngle}
      className="relative w-full h-full flex items-center justify-center overflow-hidden bg-black select-none touch-none pt-[max(3rem,env(safe-area-inset-top,0px))] pb-[max(9.5rem,calc(8.75rem+env(safe-area-inset-bottom,0px)))] max-sm:landscape:pt-11 max-sm:landscape:pb-24"
    >
      {/* WYSIWYG Camera Frame Box (True 1x uncropped field of view & native phone scale) */}
      <div
        onClick={handleClickOrTap}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={
          frameWidth && frameHeight
            ? { width: `${frameWidth}px`, height: `${frameHeight}px` }
            : { width: '100%', height: '100%' }
        }
        className="relative flex items-center justify-center overflow-hidden bg-black rounded-none sm:rounded-xl shadow-2xl"
      >
        {/* Live Video Element with scale & mirror */}
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          style={{
            transform: `${!hardwareZoomApplied && zoomLevel > 1 ? `scale(${zoomLevel})` : ''} ${isMirrored ? 'scaleX(-1)' : ''}`,
            transformOrigin: 'center center',
          }}
          className="w-full h-full object-cover transition-transform duration-100 ease-out pointer-events-none"
        />

      {/* Smartphone Camera Initializing / Permission Retry Overlay */}
      {cameraStatus === 'loading' && (
        <div className="absolute inset-0 z-25 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center pointer-events-none">
          <div className="w-14 h-14 rounded-2xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center mb-3 animate-pulse">
            <Camera className="w-7 h-7 text-amber-400" />
          </div>
          <p className="text-sm font-bold text-white">กำลังเปิดกล้องสมาร์ทโฟน...</p>
          <p className="text-xs text-slate-400 mt-1">กรุณากดอนุญาต (Allow) หากเบราว์เซอร์ถามสิทธิ์กล้อง</p>
        </div>
      )}

      {cameraStatus === 'error' && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-0 z-30 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center"
        >
          <div className="w-16 h-16 rounded-2xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center mb-4">
            <Camera className="w-8 h-8 text-rose-400" />
          </div>
          <h2 className="text-base font-bold text-white mb-1.5">ไม่สามารถเข้าถึงกล้องได้</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed mb-5">
            {cameraErrorMsg || 'กรุณาอนุญาตการใช้งานกล้องใน Safari หรือ Chrome และตรวจสอบว่าเปิดผ่าน HTTPS'}
          </p>
          {onRetryCamera && (
            <button
              type="button"
              onClick={() => onRetryCamera()}
              className="min-h-[48px] px-6 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm flex items-center gap-2 shadow-xl active:scale-95 transition-all"
            >
              <RefreshCw className="w-4 h-4" />
              <span>ลองเปิดกล้องอีกครั้ง</span>
            </button>
          )}
        </div>
      )}

      {/* Floating HUD Zoom Multiplier Badge on Pinch/Zoom */}
      {isZooming && (
        <div className="absolute top-3 z-30 pointer-events-none flex flex-col items-center animate-in fade-in zoom-in-90 duration-150">
          <div className="px-3.5 py-1 rounded-full bg-slate-950/85 backdrop-blur-md border border-amber-400/80 shadow-2xl flex items-center gap-1.5 ring-2 ring-amber-400/20">
            <span className="text-amber-400 font-bold text-[11px] uppercase tracking-wider">ซูม</span>
            <span className="text-white font-mono-numbers font-black text-sm">{zoomLevel.toFixed(1)}×</span>
          </div>
        </div>
      )}

      {/* Shutter White Flash overlay */}
      {isShutterFlashing && (
        <div className="absolute inset-0 bg-white pointer-events-none shutter-flash-active z-30" />
      )}

      {/* 3x3 Rule-of-Thirds Grid */}
      {showGrid && (
        <div className="absolute inset-0 pointer-events-none z-10 grid grid-cols-3 grid-rows-3 border border-white/15">
          <div className="border-r border-b border-white/20" />
          <div className="border-r border-b border-white/20" />
          <div className="border-b border-white/20" />
          <div className="border-r border-b border-white/20" />
          <div className="border-r border-b border-white/20" />
          <div className="border-b border-white/20" />
          <div className="border-r border-white/20" />
          <div className="border-r border-white/20" />
          <div />
        </div>
      )}

      {/* Center electrical pole surveyor crosshair with vertical plumb alignment line */}
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-10 opacity-30">
        {/* Vertical plumb guide for checking pole tilt */}
        <div className="w-[1px] h-36 bg-amber-400/60 dashed" />
        <div className="w-10 h-10 border border-amber-400/80 rounded-full absolute flex items-center justify-center">
          <div className="w-1.5 h-1.5 bg-amber-400 rounded-full" />
        </div>
      </div>

      {/* Tap-to-focus reticle with exposure sun icon */}
      {focusPoint && (
        <div
          style={{ left: focusPoint.x - 30, top: focusPoint.y - 30 }}
          className="absolute w-15 h-15 border-2 border-amber-400 rounded-sm pointer-events-none z-20 animate-pulse flex items-center justify-center"
        >
          <div className="w-1.5 h-1.5 bg-amber-400 rounded-full" />
          <Sun className="w-3.5 h-3.5 text-amber-300 absolute -right-4 -top-3 animate-spin duration-1000" />
        </div>
      )}

      {/* Live Recording HUD Header */}
      {isRecording && (
        <div className="absolute top-3 left-0 right-0 flex items-center justify-center z-20 pointer-events-none">
          <div className="bg-slate-950/85 backdrop-blur-md px-4 py-1.5 rounded-full flex items-center gap-2.5 border border-red-500/40 shadow-lg shadow-red-950/40">
            <span className="w-2.5 h-2.5 bg-red-500 rounded-full animate-rec" />
            <span className="text-xs font-semibold uppercase tracking-wider text-red-400">REC</span>
            <span className="text-sm font-mono-numbers font-bold text-white tracking-wider">
              {formatTimer(recordDurationSec)}
            </span>
          </div>
        </div>
      )}

      {/* Live On-Screen Stamp Preview (Shows user exactly what is being stamped) */}
      <div
        className={`absolute z-20 pointer-events-none transition-all duration-150 ${getPositionClasses()}`}
        style={{
          maxWidth: computedMaxWidth,
          transform: `scale(${scaleVal})`,
          transformOrigin: getTransformOrigin(),
        }}
      >
        {stampSettings.template === 'classic' ? (
          /* Thai Official TimeMark Layout (Identical to user's uploaded reference image) */
          <div className="flex flex-col select-none">
            {/* PEA Official Logo & Title Header */}
            {stampSettings.showLogo && (
              <div className="flex items-center gap-2 mb-2 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                <img
                  src="/pea-logo.png"
                  alt="PEA Logo"
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-amber-400 shadow-md object-cover bg-purple-900"
                />
                <div className="flex flex-col text-left leading-tight">
                  <span className="text-xs sm:text-sm font-bold text-white tracking-wide">
                    การไฟฟ้าส่วนภูมิภาค
                  </span>
                  <span className="text-[9px] sm:text-[10px] text-amber-300 font-semibold tracking-wider font-mono-numbers">
                    PROVINCIAL ELECTRICITY AUTHORITY
                  </span>
                </div>
              </div>
            )}

            {/* Top row: 18:12 | 04 พ.ย. 2569 \n พ. */}
            <div className="flex items-center gap-2.5">
              <span
                className="text-5xl sm:text-6xl font-bold tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]"
                style={{ fontFamily: "'Oswald', 'Plus Jakarta Sans', sans-serif" }}
              >
                {formatStampDateTime(stampData.timestamp, stampSettings.dateStyle).timeHM}
              </span>
              {/* Yellow vertical bar */}
              <div
                className="w-1.5 self-stretch rounded-full my-1 shadow-sm shrink-0"
                style={{ backgroundColor: stampSettings.accentColor }}
              />
              {/* Date & Day abbreviation */}
              <div className="flex flex-col text-white text-xs sm:text-sm font-semibold drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] leading-tight">
                <span>{formatStampDateTime(stampData.timestamp, stampSettings.dateStyle).dateFormatted}</span>
                <span className="font-bold">{formatStampDateTime(stampData.timestamp, stampSettings.dateStyle).dayShort}</span>
              </div>
            </div>

            {/* Middle row: Address lines */}
            <div className="mt-2 text-white text-xs sm:text-sm font-semibold drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] leading-relaxed">
              {(() => {
                const fullAddr = stampData.address || 'ตำบล สันทราย อำเภอ ฝาง เชียงใหม่ 50110';
                const match = fullAddr.match(/\b\d{5}\b/);
                if (match) {
                  const line1 = fullAddr.replace(match[0], '').trim().replace(/,\s*$/, '');
                  return (
                    <>
                      <div>{line1}</div>
                      <div>{match[0]}</div>
                    </>
                  );
                }
                return <div>{fullAddr}</div>;
              })()}
            </div>

            {/* Bottom row: Translucent Coordinates Box */}
            <div
              style={{
                backgroundColor: `rgba(15, 23, 42, ${Math.min(0.9, stampSettings.opacity * 0.65)})`,
              }}
              className="mt-2.5 px-3.5 py-2.5 rounded-2xl border border-white/20 backdrop-blur-sm inline-block shadow-2xl max-w-fit"
            >
              <div className="text-xs sm:text-sm text-slate-100 font-mono-numbers font-medium leading-snug">
                <div>ละติจูดและลองจิจูด: {stampData.latitude !== null ? stampData.latitude.toFixed(6) : '19.891025'},</div>
                <div>{stampData.longitude !== null ? stampData.longitude.toFixed(6) : '99.223338'}</div>
                {stampSettings.showElectricalTag && (stampData.poleId || stampData.surveyType || stampData.voltageLevel) && (
                  <div className="text-amber-300 font-bold mt-1.5 pt-1.5 border-t border-white/15 text-[11px] sm:text-xs truncate flex items-center gap-1.5">
                    <span>⚡</span>
                    <span>
                      {[stampData.surveyType || 'แก้ไขไฟฟ้าขัดข้อง', stampData.poleId ? `เสา ${stampData.poleId}` : '', stampData.voltageLevel].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Alternative Card Box for Other Templates */
          <div
            style={{
              backgroundColor: `rgba(15, 23, 42, ${stampSettings.opacity * 0.85})`,
              borderColor: 'rgba(255, 255, 255, 0.18)',
            }}
            className="p-3 rounded-xl border backdrop-blur-md shadow-2xl text-white text-xs max-w-md"
          >
            {/* Header row: Time & Date */}
            {stampSettings.showDateTime && (
              <div className="flex items-baseline gap-2 mb-1 flex-wrap">
                <span className="text-xl font-bold font-mono-numbers text-white tracking-tight">
                  {timeStr}
                </span>
                <span className="text-xs font-medium text-slate-300">
                  {dateStr}
                </span>
              </div>
            )}

            {/* GPS Coordinates line */}
            {stampSettings.showCoords && (
              <div className="flex items-center gap-1.5 my-0.5 flex-wrap">
                <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: stampSettings.accentColor }} />
                <span
                  className="font-mono-numbers font-semibold tracking-tight"
                  style={{ color: stampSettings.accentColor }}
                >
                  {coordStr}
                </span>
                {stampData.accuracy && (
                  <span className="text-[10px] text-slate-400 font-mono-numbers">
                    (±{Math.round(stampData.accuracy)}m)
                  </span>
                )}
              </div>
            )}

            {/* Telemetry row (Heading, Elevation) */}
            {(stampSettings.showElevation || stampSettings.showCompass) && (
              <div className="flex items-center gap-3 text-[11px] text-slate-300 my-0.5">
                {stampSettings.showElevation && stampData.altitude !== null && (
                  <div className="flex items-center gap-1">
                    <Mountain className="w-3 h-3 text-slate-400" />
                    <span>{Math.round(stampData.altitude)} m MSL</span>
                  </div>
                )}
                {stampSettings.showCompass && headingStr && (
                  <div className="flex items-center gap-1">
                    <Navigation className="w-3 h-3 text-slate-400" />
                    <span>{headingStr}</span>
                  </div>
                )}
              </div>
            )}

            {/* Address Line */}
            {stampSettings.showAddress && stampData.address && (
              <div className="text-[11px] text-slate-200 mt-1 line-clamp-2 leading-relaxed">
                📍 {stampData.address}
              </div>
            )}
          </div>
        )}
        </div>
      </div>
    </div>
  );
};
