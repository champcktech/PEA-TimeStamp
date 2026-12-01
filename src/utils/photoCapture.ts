import { CapturedMedia, StampData, StampSettings } from '../types/camera';
import { formatDateForFileName } from './recorder';
import { drawTimestampOverlay, loadPeaLogo } from './stampRenderer';

/**
 * Compute exact WYSIWYG source crop and output dimensions matching the live
 * `<video className="object-cover">` viewfinder orientation (portrait or landscape).
 */
export function computeCaptureGeometry(
  videoElement: HTMLVideoElement,
  zoomLevel: number = 1,
  targetMinShortSide: number = 1080,
  maxShortSide: number = 1920
) {
  const vw = videoElement.videoWidth || 1920;
  const vh = videoElement.videoHeight || 1080;

  // Match the actual on-screen viewfinder aspect ratio
  const cw = videoElement.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : vw);
  const ch = videoElement.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : vh);

  const visibleAspect = cw > 0 && ch > 0 ? cw / ch : vw / vh;
  const videoAspect = vw / vh;

  // Determine the region visible inside CSS `object-cover` before zoom
  let baseCropW: number;
  let baseCropH: number;
  if (videoAspect > visibleAspect) {
    // Camera stream is wider than viewfinder (e.g. 16:9 sensor on portrait phone)
    baseCropH = vh;
    baseCropW = vh * visibleAspect;
  } else {
    // Camera stream is taller than viewfinder
    baseCropW = vw;
    baseCropH = vw / visibleAspect;
  }

  // Apply digital zoom on top of visible region
  const z = Math.max(1, zoomLevel);
  const cropW = baseCropW / z;
  const cropH = baseCropH / z;
  const cropX = (vw - cropW) / 2;
  const cropY = (vh - cropH) / 2;

  // Output dimensions preserving exact portrait/landscape orientation
  const rawShortSide = Math.min(baseCropW, baseCropH);
  const desiredShortSide = Math.min(maxShortSide, Math.max(targetMinShortSide, Math.round(rawShortSide)));

  let outW: number;
  let outH: number;
  if (visibleAspect < 1) {
    outW = desiredShortSide;
    outH = Math.round(desiredShortSide / visibleAspect);
  } else {
    outH = desiredShortSide;
    outW = Math.round(desiredShortSide * visibleAspect);
  }

  // Ensure even dimensions for video/image encoders
  outW = outW % 2 === 0 ? outW : outW + 1;
  outH = outH % 2 === 0 ? outH : outH + 1;

  return { vw, vh, cropX, cropY, cropW, cropH, outW, outH };
}

/**
 * Capture a high-resolution photo from the live video feed
 * matching the exact portrait/landscape framing of the viewfinder,
 * and burn the TimeMark timestamp & GPS overlay directly into the JPEG file.
 */
export async function captureStampedPhoto(
  videoElement: HTMLVideoElement,
  stampData: StampData,
  stampSettings: StampSettings,
  isMirrored: boolean = false,
  zoomLevel: number = 1
): Promise<CapturedMedia> {
  const { cropX, cropY, cropW, cropH, outW: width, outH: height } = computeCaptureGeometry(
    videoElement,
    zoomLevel,
    1080,
    1920
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not create canvas 2D context for photo capture');
  }

  // Draw camera frame (mirror if front camera)
  if (isMirrored) {
    ctx.save();
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(videoElement, cropX, cropY, cropW, cropH, 0, 0, width, height);
    ctx.restore();
  } else {
    ctx.drawImage(videoElement, cropX, cropY, cropW, cropH, 0, 0, width, height);
  }

  // Ensure PEA logo is ready in memory
  try {
    await loadPeaLogo();
  } catch (e) {
    console.warn('PEA logo load error:', e);
  }

  // Stamp current exact timestamp & GPS metadata directly on image
  const captureData = { ...stampData, timestamp: new Date() };
  drawTimestampOverlay(ctx, width, height, captureData, stampSettings);

  // Convert to high-quality JPEG Blob
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Canvas toBlob failed'));
      },
      'image/jpeg',
      0.96
    );
  });

  const url = URL.createObjectURL(blob);
  const thumbnailUrl = canvas.toDataURL('image/jpeg', 0.85);
  const now = new Date();
  const fileName = `TIMEMARK_PHOTO_${formatDateForFileName(now)}.jpg`;

  return {
    id: `photo_${now.getTime()}`,
    type: 'photo',
    url,
    blob,
    thumbnailUrl,
    timestamp: now,
    fileName,
    metadata: captureData,
    fileSizeBytes: blob.size,
    width,
    height,
  };
}
