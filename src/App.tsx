import { useState, useEffect, useRef, useCallback } from 'react';
import { CapturedMedia, StampData, StampSettings } from './types/camera';
import { reverseGeocode, calculateDistanceMeters } from './utils/geo';
import { soundManager } from './utils/audio';
import { captureStampedPhoto } from './utils/photoCapture';
import { CanvasVideoRecorder } from './utils/recorder';
import { CameraViewfinder } from './components/CameraViewfinder';
import { CameraControls } from './components/CameraControls';
import { StampSettingsModal } from './components/StampSettingsModal';
import { QuickNoteDrawer } from './components/QuickNoteDrawer';
import { GalleryModal } from './components/GalleryModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { CheckCircle2, AlertCircle, Share2 } from 'lucide-react';

const DEFAULT_STAMP_SETTINGS: StampSettings = {
  template: 'classic',
  position: 'bottom-left',
  dateStyle: 'thai',
  coordFormat: 'decimal',
  showLogo: true,
  logoText: 'การไฟฟ้าส่วนภูมิภาค สาขาฝาง',
  showAddress: true,
  showCoords: true,
  showDateTime: true,
  showNote: false,
  showElevation: false,
  showCompass: false,
  showElectricalTag: true,
  accentColor: '#FFB800',
  opacity: 0.88,
  fontSizeScale: 1.25,
};

export default function App() {
  // Video element ref
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Active camera stream & recorder instances
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<CanvasVideoRecorder | null>(null);
  const recordAudioTrackRef = useRef<MediaStreamTrack | null>(null);
  const wakeLockRef = useRef<unknown>(null);
  const hardwareZoomAppliedRef = useRef<boolean>(false);
  const sensorPermissionRequestedRef = useRef<boolean>(false);

  // Mode: Photo or Video
  const [mode, setMode] = useState<'photo' | 'video'>('photo');

  // Camera hardware state
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [backLenses, setBackLenses] = useState<Array<{ deviceId: string; label: string; shortLabel: string }>>([]);
  const [activeBackDeviceId, setActiveBackDeviceId] = useState<string | null>(null);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [isTorchSupported, setIsTorchSupported] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [minZoom, setMinZoom] = useState<number>(1);
  const [maxZoom, setMaxZoom] = useState<number>(6);
  const [hardwareZoomApplied, setHardwareZoomApplied] = useState(false);
  const [orientationAngle, setOrientationAngle] = useState<number>(0);
  const [cameraStatus, setCameraStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [cameraErrorMsg, setCameraErrorMsg] = useState<string | null>(null);

  // Video Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordDurationSec, setRecordDurationSec] = useState(0);

  // Flash animation trigger
  const [isShutterFlashing, setIsShutterFlashing] = useState(false);

  // Toast notification
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'info' | 'error'; action?: { label: string; onClick: () => void } } | null>(null);

  // Stamp Data (GPS, Clock, Address, Electrical Asset Info)
  const [stampData, setStampData] = useState<StampData>({
    timestamp: new Date(),
    latitude: 19.891025,
    longitude: 99.223338,
    accuracy: 3,
    altitude: 460,
    heading: 180,
    address: 'ตำบล สันทราย อำเภอ ฝาง เชียงใหม่ 50110',
    note: '',
    project: 'งานสำรวจระบบจำหน่ายไฟฟ้า',
    inspector: 'ช่างสำรวจ กฟภ.',
    poleId: 'PEA-01',
    voltageLevel: '22 kV',
    surveyType: 'แก้ไขไฟฟ้าขัดข้อง',
  });

  // Stamp Customization Settings
  const [stampSettings, setStampSettings] = useState<StampSettings>(DEFAULT_STAMP_SETTINGS);

  // Gallery of captured media
  const [mediaList, setMediaList] = useState<CapturedMedia[]>([]);

  // Modals state
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isQuickNotesOpen, setIsQuickNotesOpen] = useState(false);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [showInstallBanner, setShowInstallBanner] = useState(true);

  // Toast trigger helper
  const showToast = useCallback((
    text: string,
    type: 'success' | 'info' | 'error' = 'success',
    action?: { label: string; onClick: () => void }
  ) => {
    setToastMessage({ text, type, action });
    setTimeout(() => {
      setToastMessage(null);
    }, 3400);
  }, []);

  // Screen Wake Lock API for smartphones (keeps screen awake during camera use & recording)
  useEffect(() => {
    const requestWakeLock = async () => {
      try {
        if ('wakeLock' in navigator && !wakeLockRef.current) {
          wakeLockRef.current = await (navigator as unknown as { wakeLock: { request: (t: string) => Promise<unknown> } }).wakeLock.request('screen');
        }
      } catch {}
    };

    requestWakeLock();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (wakeLockRef.current && typeof (wakeLockRef.current as { release?: () => Promise<void> }).release === 'function') {
        (wakeLockRef.current as { release: () => Promise<void> }).release();
        wakeLockRef.current = null;
      }
    };
  }, []);

  // Screen Orientation detection
  useEffect(() => {
    const updateOrientation = () => {
      if (typeof window !== 'undefined') {
        const angle = window.screen?.orientation?.angle ?? (window.innerWidth > window.innerHeight ? 90 : 0);
        setOrientationAngle(angle);
      }
    };
    updateOrientation();
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
    };
  }, []);

  // Live real-time clock update (every 1 second)
  useEffect(() => {
    const clockInterval = setInterval(() => {
      setStampData((prev) => ({
        ...prev,
        timestamp: new Date(),
      }));
    }, 1000);
    return () => clearInterval(clockInterval);
  }, []);

  // Track last reverse-geocoded coordinates to prevent redundant network calls
  const lastGeocodedCoordsRef = useRef<{ lat: number; lon: number } | null>(null);
  const isGeocodingRef = useRef(false);

  // Automatically fetch human-readable Thai address from GPS coordinates
  const updateAddressFromCoords = useCallback(async (lat: number | null, lon: number | null, force: boolean = false) => {
    if (lat === null || lon === null || isNaN(lat) || isNaN(lon)) return;

    if (!force && lastGeocodedCoordsRef.current) {
      const dist = calculateDistanceMeters(
        lastGeocodedCoordsRef.current.lat,
        lastGeocodedCoordsRef.current.lon,
        lat,
        lon
      );
      // Only re-query if moved more than 35 meters
      if (dist < 35) return;
    }

    if (isGeocodingRef.current && !force) return;
    isGeocodingRef.current = true;

    try {
      const addr = await reverseGeocode(lat, lon);
      if (addr) {
        lastGeocodedCoordsRef.current = { lat, lon };
        setStampData((prev) => ({ ...prev, address: addr }));
      }
    } catch (e) {
      console.warn('Auto reverse geocoding error:', e);
    } finally {
      isGeocodingRef.current = false;
    }
  }, []);

  // Geolocation & Device Sensors watcher
  const requestGeolocation = useCallback(() => {
    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = position.coords.latitude;
          const lon = position.coords.longitude;
          const acc = position.coords.accuracy;
          const alt = position.coords.altitude;
          const hdg = position.coords.heading;

          setStampData((prev) => ({
            ...prev,
            latitude: lat,
            longitude: lon,
            accuracy: acc,
            altitude: alt !== null ? alt : prev.altitude,
            heading: hdg !== null ? hdg : prev.heading,
          }));

          updateAddressFromCoords(lat, lon, true);
        },
        (err) => {
          console.warn('Geolocation initial query error:', err.message);
          if (stampData.latitude && stampData.longitude) {
            updateAddressFromCoords(stampData.latitude, stampData.longitude, false);
          }
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );

      // Continuous watcher for moving surveyors
      const watchId = navigator.geolocation.watchPosition(
        async (position) => {
          const lat = position.coords.latitude;
          const lon = position.coords.longitude;
          setStampData((prev) => ({
            ...prev,
            latitude: lat,
            longitude: lon,
            accuracy: position.coords.accuracy,
            altitude: position.coords.altitude ?? prev.altitude,
            heading: position.coords.heading ?? prev.heading,
          }));

          updateAddressFromCoords(lat, lon, false);
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 }
      );

      return () => navigator.geolocation.clearWatch(watchId);
    }
  }, [updateAddressFromCoords, stampData.latitude, stampData.longitude]);

  useEffect(() => {
    const cleanup = requestGeolocation();
    return () => {
      if (typeof cleanup === 'function') cleanup();
    };
  }, [requestGeolocation]);

  // Compass heading from device orientation sensor (including iOS 13+ permission flow)
  const attachCompassListener = useCallback(() => {
    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.alpha !== null && !isNaN(e.alpha)) {
        const heading = (e as unknown as { webkitCompassHeading?: number }).webkitCompassHeading ?? (360 - e.alpha);
        setStampData((prev) => ({ ...prev, heading: Math.round(heading) }));
      }
    };

    if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
      window.addEventListener('deviceorientation', handleOrientation, true);
      return () => window.removeEventListener('deviceorientation', handleOrientation, true);
    }
    return undefined;
  }, []);

  useEffect(() => {
    const cleanup = attachCompassListener();
    return () => {
      if (cleanup) cleanup();
    };
  }, [attachCompassListener]);

  // Request iOS 13+ motion/compass permission safely on first tap
  const handleUserInteraction = useCallback(async () => {
    if (sensorPermissionRequestedRef.current) return;
    sensorPermissionRequestedRef.current = true;
    try {
      const DevOrientation = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof DevOrientation !== 'undefined' && typeof DevOrientation.requestPermission === 'function') {
        const result = await DevOrientation.requestPermission();
        if (result === 'granted') {
          attachCompassListener();
        }
      }
    } catch {
      // Ignore if not iOS or denied
    }
  }, [attachCompassListener]);

  // Initialize camera stream (Physical smartphone camera tuned for native 1x wide FOV)
  const initCamera = useCallback(async (facing: 'environment' | 'user', preferredDeviceId: string | null = null) => {
    setCameraStatus('loading');
    setCameraErrorMsg(null);
    setTorchEnabled(false);
    hardwareZoomAppliedRef.current = false;
    setHardwareZoomApplied(false);

    // Stop existing stream cleanly before requesting next camera
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('เบราว์เซอร์นี้ไม่รองรับการเปิดกล้อง หรือไม่ได้เชื่อมต่อผ่าน HTTPS');
      }

      const isPortrait = typeof window !== 'undefined' && window.innerHeight > window.innerWidth;
      const targetRatio = isPortrait ? 3 / 4 : 4 / 3;
      const sourceConstraint: MediaTrackConstraints =
        facing === 'environment' && preferredDeviceId
          ? { deviceId: { exact: preferredDeviceId } }
          : { facingMode: { ideal: facing } };

      // Try native 4:3 / 3:4 full-sensor constraints with resizeMode: 'none' first so Chrome/Android
      // won't take a 16:9 EIS-cropped stream and crop it a second time down to 3:4.
      // Avoid requesting 1920px height/width which often forces 1080p 16:9 video mode with EIS crop.
      const attemptConstraints: MediaStreamConstraints[] = [
        {
          video: {
            ...sourceConstraint,
            aspectRatio: { ideal: targetRatio },
            width: { ideal: isPortrait ? 1080 : 1440 },
            height: { ideal: isPortrait ? 1440 : 1080 },
            resizeMode: 'none',
          } as MediaTrackConstraints,
          audio: false,
        },
        {
          video: {
            ...sourceConstraint,
            aspectRatio: { ideal: targetRatio },
            width: { ideal: isPortrait ? 1080 : 1440 },
            height: { ideal: isPortrait ? 1440 : 1080 },
          },
          audio: false,
        },
        {
          video: { facingMode: { ideal: facing } },
          audio: false,
        },
      ];

      let stream: MediaStream | null = null;
      let lastErr: unknown = null;
      for (const constraints of attemptConstraints) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch (err) {
          lastErr = err;
        }
      }

      if (!stream) {
        throw lastErr || new Error('Unable to open camera');
      }

      let videoTrack = stream.getVideoTracks()[0];

      // If browser still delivered a cropped 16:9 / 9:16 stream (common when 1440x1080 isn't a native step),
      // nudge it to standard uncropped 1280x960 / 960x1280 native 4:3 sensor format.
      if (videoTrack) {
        const initialSettings = videoTrack.getSettings?.();
        if (initialSettings?.width && initialSettings?.height) {
          const deliveredRatio = initialSettings.width / initialSettings.height;
          if (deliveredRatio > 1.5 || deliveredRatio < 0.65) {
            try {
              await videoTrack.applyConstraints({
                aspectRatio: { ideal: targetRatio },
                width: { ideal: isPortrait ? 960 : 1280 },
                height: { ideal: isPortrait ? 1280 : 960 },
              });
            } catch {
              // Keep existing working stream if device only supports one mode
            }
          }
        }
      }

      // Inspect enumerated cameras after permission is granted to build rear lens switcher
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = devices.filter((d) => d.kind === 'videoinput');
        setHasMultipleCameras(videoInputs.length > 1);

        const rearCandidates = videoInputs.filter((d) => {
          const lbl = (d.label || '').toLowerCase();
          const isFront =
            lbl.includes('front') ||
            lbl.includes('user') ||
            lbl.includes('facetime') ||
            lbl.includes('selfie') ||
            lbl.includes('หน้า');
          return !isFront;
        });

        const formattedRear = rearCandidates.map((d, idx) => {
          const lbl = (d.label || '').toLowerCase();
          let shortLabel = `เลนส์ ${idx + 1}`;
          if (lbl.includes('ultra')) shortLabel = '0.5×';
          else if (lbl.includes('tele')) shortLabel = '2×';
          else if (lbl.includes('macro')) shortLabel = 'Macro';
          else if (lbl.includes('dual') || lbl.includes('triple') || lbl.includes('wide') || lbl.includes('camera2 0')) {
            shortLabel = '1×';
          }
          return { deviceId: d.deviceId, label: d.label || `Camera ${idx + 1}`, shortLabel };
        });
        setBackLenses(formattedRear);

        const currentDevId = videoTrack?.getSettings?.().deviceId || null;
        if (facing === 'environment' && currentDevId) {
          setActiveBackDeviceId(currentDevId);
        }
      } catch {}

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch {
          // Autoplay promise handled gracefully on iOS Safari
        }
      }

      // Check torch & zoom capabilities on smartphones and ensure camera starts at true 1x
      videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        const capabilities = (videoTrack as unknown as {
          getCapabilities?: () => { torch?: boolean; zoom?: { min: number; max: number; step: number } };
        }).getCapabilities?.();
        setIsTorchSupported(Boolean(capabilities?.torch));

        if (capabilities?.zoom) {
          const rawMin = capabilities.zoom.min ?? 1;
          const rawMax = capabilities.zoom.max ?? 6;
          // Some older drivers report percentage zoom (100..800) instead of ratio (1..8)
          const isNormalized = rawMin > 0 && rawMin < 10 && rawMax <= 30;

          if (isNormalized) {
            const safeMin = rawMin < 1 ? Math.round(rawMin * 10) / 10 : 1;
            const safeMax = Math.min(8, Math.max(6, Math.round(rawMax * 10) / 10));
            setMinZoom(safeMin);
            setMaxZoom(safeMax);

            const startZoom = rawMin <= 1 ? 1 : rawMin;
            setZoomLevel(startZoom);
            (videoTrack as unknown as { applyConstraints: (c: unknown) => Promise<void> })
              .applyConstraints({ advanced: [{ zoom: startZoom }] })
              .then(() => {
                hardwareZoomAppliedRef.current = true;
                setHardwareZoomApplied(true);
              })
              .catch(() => {
                hardwareZoomAppliedRef.current = false;
                setHardwareZoomApplied(false);
              });
          } else {
            setMinZoom(1);
            setMaxZoom(6);
            setZoomLevel(1);
          }
        } else {
          setMinZoom(1);
          setMaxZoom(6);
          setZoomLevel(1);
        }
      }

      setCameraStatus('ready');
    } catch (err) {
      console.warn('Physical camera access error:', err);
      const errName = (err as { name?: string })?.name;
      const msg =
        errName === 'NotAllowedError' || errName === 'PermissionDeniedError'
          ? 'สิทธิ์การเข้าถึงกล้องถูกปฏิเสธ กรุณาเปิดอนุญาตกล้องในการตั้งค่าเบราว์เซอร์ (Safari / Chrome) แล้วกดลองใหม่'
          : errName === 'NotFoundError' || errName === 'DevicesNotFoundError'
          ? 'ไม่พบกล้องบนอุปกรณ์นี้ กรุณาตรวจสอบการเชื่อมต่อกล้อง'
          : 'ไม่สามารถเปิดกล้องได้ กรุณาเปิดผ่าน HTTPS และอนุญาตสิทธิ์กล้อง';

      setCameraErrorMsg(msg);
      setCameraStatus('error');
      showToast('กรุณาอนุญาตการเข้าถึงกล้องในเบราว์เซอร์ เพื่อใช้งานกล้องถ่ายภาพ', 'error');
    }
  }, [showToast]);

  // Run camera initialization on mount and when facingMode changes
  useEffect(() => {
    initCamera(facingMode, facingMode === 'environment' ? activeBackDeviceId : null);
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facingMode, initCamera]);

  // Unified Zoom Change handler (handles hardware camera sensor zoom + digital crop fallback)
  const handleZoomChange = useCallback((newZoom: number | ((prev: number) => number)) => {
    setZoomLevel((prev) => {
      const nextVal = typeof newZoom === 'function' ? newZoom(prev) : newZoom;
      const clamped = Math.max(minZoom, Math.min(maxZoom, Math.round(nextVal * 10) / 10));

      if (streamRef.current) {
        const track = streamRef.current.getVideoTracks()[0];
        if (track) {
          const caps = (track as unknown as {
            getCapabilities?: () => { zoom?: { min: number; max: number; step: number } };
          }).getCapabilities?.();
          if (caps?.zoom && caps.zoom.min > 0 && caps.zoom.min < 10 && caps.zoom.max <= 30) {
            const hwMin = caps.zoom.min || 1;
            const hwMax = caps.zoom.max || 8;
            const target = Math.max(hwMin, Math.min(hwMax, clamped));
            (track as unknown as { applyConstraints: (c: unknown) => Promise<void> })
              .applyConstraints({ advanced: [{ zoom: target }] })
              .then(() => {
                hardwareZoomAppliedRef.current = true;
                setHardwareZoomApplied(true);
              })
              .catch(() => {
                hardwareZoomAppliedRef.current = false;
                setHardwareZoomApplied(false);
              });
          } else {
            hardwareZoomAppliedRef.current = false;
            setHardwareZoomApplied(false);
          }
        }
      }

      if (recorderRef.current) {
        recorderRef.current.setZoomLevel(hardwareZoomAppliedRef.current ? 1 : Math.max(1, clamped));
      }

      return clamped;
    });
  }, [minZoom, maxZoom]);

  // Camera switch (Front / Back) - state change triggers initCamera via useEffect cleanly
  const handleSwitchCamera = () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    handleZoomChange(1);
    setFacingMode(nextFacing);
  };

  // Switch between physical rear camera lenses (e.g., Ultra-Wide / 1x Wide / Telephoto)
  const handleSelectBackLens = (deviceId: string) => {
    setActiveBackDeviceId(deviceId);
    handleZoomChange(1);
    initCamera('environment', deviceId);
  };

  // Torch / Flashlight toggle
  const handleToggleTorch = async () => {
    if (!streamRef.current) return;
    const videoTrack = streamRef.current.getVideoTracks()[0];
    if (!videoTrack) return;

    try {
      const nextTorch = !torchEnabled;
      await (videoTrack as unknown as { applyConstraints: (c: unknown) => Promise<void> }).applyConstraints({
        advanced: [{ torch: nextTorch }],
      });
      setTorchEnabled(nextTorch);
    } catch (e) {
      console.warn('Failed to toggle torch:', e);
    }
  };

  // Sound Mute Toggle
  const handleToggleMute = () => {
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    soundManager.muted = nextMute;
  };

  // Safe auto-download helper (guards against iOS standalone PWA blob navigation)
  const triggerDeviceSave = (media: CapturedMedia) => {
    try {
      const ua = navigator.userAgent.toLowerCase();
      const isIOS = /iphone|ipad|ipod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const isStandalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;

      if (isIOS && isStandalone) {
        return;
      }

      const link = document.createElement('a');
      link.href = media.url;
      link.download = media.fileName;
      link.rel = 'noopener';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        if (document.body.contains(link)) {
          document.body.removeChild(link);
        }
      }, 300);
    } catch (saveErr) {
      console.warn('Auto save media error:', saveErr);
    }
  };

  // Quick Share helper for smartphone (supports iOS MP4 & Android WebM/JPG)
  const handleQuickShare = async (media: CapturedMedia) => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        const fileType = media.blob.type || (media.type === 'video' ? 'video/mp4' : 'image/jpeg');
        const file = new File([media.blob], media.fileName, { type: fileType });
        await navigator.share({
          title: 'PEATimeStamp GPS Record',
          text: `บันทึกเมื่อ ${media.timestamp.toLocaleTimeString()} พิกัด: ${media.metadata.latitude}, ${media.metadata.longitude}`,
          files: [file],
        });
      } catch {
        setIsGalleryOpen(true);
      }
    } else {
      setIsGalleryOpen(true);
    }
  };

  // Capture Photo Handler
  const handleCapturePhoto = async () => {
    if (!videoRef.current || cameraStatus !== 'ready') return;
    handleUserInteraction();

    soundManager.playShutter();
    soundManager.vibrate([20, 60, 20]);

    setIsShutterFlashing(true);
    setTimeout(() => setIsShutterFlashing(false), 240);

    try {
      const isMirrored = facingMode === 'user';
      const effectiveZoom = hardwareZoomAppliedRef.current ? 1 : zoomLevel;
      const captured = await captureStampedPhoto(
        videoRef.current,
        stampData,
        stampSettings,
        isMirrored,
        effectiveZoom
      );

      triggerDeviceSave(captured);

      setMediaList((prev) => [captured, ...prev]);
      showToast(
        '📸 บันทึกภาพประทับเวลาแล้ว!',
        'success',
        {
          label: 'แชร์ / บันทึก',
          onClick: () => handleQuickShare(captured),
        }
      );
    } catch (err) {
      console.error('Error capturing photo:', err);
      showToast('ไม่สามารถบันทึกภาพได้ กรุณาลองใหม่อีกครั้ง', 'error');
    }
  };

  // Start Video Recording Handler (lazily acquires microphone audio with silent fallback)
  const handleStartVideoRecord = async () => {
    if (!videoRef.current || isRecording || cameraStatus !== 'ready') return;
    handleUserInteraction();

    try {
      soundManager.playRecordStart();
      soundManager.vibrate([40, 80, 40]);

      let audioTrack: MediaStreamTrack | null = streamRef.current?.getAudioTracks()[0] || null;
      if (!audioTrack && !isMuted && navigator.mediaDevices?.getUserMedia) {
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          audioTrack = audioStream.getAudioTracks()[0] || null;
          recordAudioTrackRef.current = audioTrack;
        } catch {
          // Mic denied/unavailable on phone: record video silently without failing
          audioTrack = null;
        }
      }

      const isMirrored = facingMode === 'user';
      const effectiveZoom = hardwareZoomAppliedRef.current ? 1 : zoomLevel;

      const recorder = new CanvasVideoRecorder(videoRef.current, audioTrack, isMirrored, effectiveZoom);
      recorderRef.current = recorder;

      setRecordDurationSec(0);
      setIsRecording(true);

      await recorder.start(
        () => stampData,
        () => stampSettings,
        (durationSec) => setRecordDurationSec(durationSec)
      );
    } catch (err) {
      console.error('Failed to start video recording:', err);
      if (recordAudioTrackRef.current) {
        recordAudioTrackRef.current.stop();
        recordAudioTrackRef.current = null;
      }
      setIsRecording(false);
      showToast('ไม่สามารถเริ่มบันทึกวิดีโอได้ (เบราว์เซอร์อาจไม่รองรับ)', 'error');
    }
  };

  // Stop Video Recording Handler
  const handleStopVideoRecord = async () => {
    if (!recorderRef.current || !isRecording) return;

    try {
      soundManager.playRecordStop();
      soundManager.vibrate(80);

      const capturedVideo = await recorderRef.current.stop(stampData);
      recorderRef.current = null;
      if (recordAudioTrackRef.current) {
        recordAudioTrackRef.current.stop();
        recordAudioTrackRef.current = null;
      }
      setIsRecording(false);
      setRecordDurationSec(0);

      triggerDeviceSave(capturedVideo);

      setMediaList((prev) => [capturedVideo, ...prev]);
      showToast(
        '🎥 บันทึกวิดีโอประทับเวลาแล้ว!',
        'success',
        {
          label: 'ดูวิดีโอ / ส่งแชร์',
          onClick: () => handleQuickShare(capturedVideo),
        }
      );
    } catch (err) {
      console.error('Failed to stop video recording:', err);
      if (recordAudioTrackRef.current) {
        recordAudioTrackRef.current.stop();
        recordAudioTrackRef.current = null;
      }
      setIsRecording(false);
      showToast('เกิดข้อผิดพลาดในการบันทึกวิดีโอ', 'error');
    }
  };

  // Hardware / Bluetooth selfie stick / Keyboard shutter trigger
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (mode === 'photo') {
          handleCapturePhoto();
        } else {
          if (isRecording) handleStopVideoRecord();
          else handleStartVideoRecord();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mode, isRecording, zoomLevel, stampData, stampSettings, cameraStatus]);

  // Delete media item from gallery
  const handleDeleteMedia = (id: string) => {
    setMediaList((prev) => {
      const item = prev.find((m) => m.id === id);
      if (item) {
        URL.revokeObjectURL(item.url);
      }
      return prev.filter((m) => m.id !== id);
    });
    showToast('ลบไฟล์เรียบร้อยแล้ว', 'info');
  };

  const lastThumbnail = mediaList.length > 0 ? mediaList[0].thumbnailUrl : null;
  const isMirrored = facingMode === 'user';

  return (
    <div className="relative w-screen h-[100dvh] max-h-[100dvh] overflow-hidden bg-black text-slate-100 flex flex-col font-sans select-none touch-none">
      {/* Offline Field Indicator */}
      <OfflineIndicator />

      {/* Dismissible Mobile Install Prompt Banner (Top-right compact chip if installable) */}
      {showInstallBanner && !isRecording && (
        <div
          style={{ top: 'max(3.5rem, calc(env(safe-area-inset-top, 0px) + 3rem))' }}
          className="fixed right-3 z-30 flex items-center gap-1"
        >
          <PWAInstallButton variant="compact" />
          <button
            type="button"
            onClick={() => setShowInstallBanner(false)}
            className="sr-only"
            aria-label="ซ่อนปุ่มติดตั้ง"
          />
        </div>
      )}

      {/* Toast Notification Banner (Mobile optimized pill) */}
      {toastMessage && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 pointer-events-auto transition-all duration-300 max-w-[92vw]">
          <div
            className={`px-4 py-2.5 rounded-full text-xs font-semibold shadow-2xl flex items-center gap-2.5 backdrop-blur-md border ${
              toastMessage.type === 'success'
                ? 'bg-emerald-950/95 text-emerald-200 border-emerald-500/50'
                : toastMessage.type === 'error'
                ? 'bg-rose-950/95 text-rose-200 border-rose-500/50'
                : 'bg-slate-900/95 text-slate-200 border-slate-700/70'
            }`}
          >
            {toastMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span className="truncate">{toastMessage.text}</span>
            {toastMessage.action && (
              <button
                onClick={toastMessage.action.onClick}
                className="ml-1 min-h-[32px] px-2.5 py-1 rounded-full bg-emerald-500 text-slate-950 font-bold text-[11px] hover:bg-emerald-400 shrink-0 flex items-center gap-1 shadow"
              >
                <Share2 className="w-3 h-3" />
                <span>{toastMessage.action.label}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Fullscreen Camera Viewfinder */}
      <main className="relative flex-1 w-full h-full overflow-hidden">
        <CameraViewfinder
          videoRef={videoRef}
          showGrid={showGrid}
          isMirrored={isMirrored}
          stampData={stampData}
          stampSettings={stampSettings}
          isRecording={isRecording}
          recordDurationSec={recordDurationSec}
          isShutterFlashing={isShutterFlashing}
          zoomLevel={zoomLevel}
          setZoomLevel={handleZoomChange}
          minZoom={minZoom}
          maxZoom={maxZoom}
          orientationAngle={orientationAngle}
          hardwareZoomApplied={hardwareZoomApplied}
          cameraStatus={cameraStatus}
          cameraErrorMsg={cameraErrorMsg}
          onRetryCamera={() => initCamera(facingMode, facingMode === 'environment' ? activeBackDeviceId : null)}
          onUserInteraction={handleUserInteraction}
        />

        {/* Camera Controls Layer (Thumb Ergonomics) */}
        <CameraControls
          mode={mode}
          setMode={setMode}
          onCapturePhoto={handleCapturePhoto}
          onStartVideoRecord={handleStartVideoRecord}
          onStopVideoRecord={handleStopVideoRecord}
          isRecording={isRecording}
          recordDurationSec={recordDurationSec}
          onSwitchCamera={handleSwitchCamera}
          hasMultipleCameras={hasMultipleCameras}
          facingMode={facingMode}
          backLenses={backLenses}
          activeBackDeviceId={activeBackDeviceId}
          onSelectBackLens={handleSelectBackLens}
          showGrid={showGrid}
          setShowGrid={setShowGrid}
          torchEnabled={torchEnabled}
          onToggleTorch={handleToggleTorch}
          isTorchSupported={isTorchSupported}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenGallery={() => setIsGalleryOpen(true)}
          onOpenQuickNotes={() => setIsQuickNotesOpen(true)}
          galleryCount={mediaList.length}
          lastMediaThumbnail={lastThumbnail}
          gpsAccuracy={stampData.accuracy}
          currentProject={stampData.project}
          poleId={stampData.poleId}
          zoomLevel={zoomLevel}
          setZoomLevel={handleZoomChange}
          minZoom={minZoom}
          maxZoom={maxZoom}
        />
      </main>

      {/* Stamp Customization Settings Modal */}
      <StampSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={stampSettings}
        setSettings={setStampSettings}
      />

      {/* Quick Notes & Project Drawer */}
      <QuickNoteDrawer
        isOpen={isQuickNotesOpen}
        onClose={() => setIsQuickNotesOpen(false)}
        stampData={stampData}
        setStampData={setStampData}
        onRefreshGps={requestGeolocation}
      />

      {/* Media Gallery & Stamped File Viewer */}
      <GalleryModal
        isOpen={isGalleryOpen}
        onClose={() => setIsGalleryOpen(false)}
        mediaList={mediaList}
        onDeleteMedia={handleDeleteMedia}
      />
    </div>
  );
}
