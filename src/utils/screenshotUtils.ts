import { domToJpeg } from 'modern-screenshot';

export interface ProcessedScreenshot {
  dataUrl: string;
  fileName: string;
  sizeKb: number;
}

const MAX_DIMENSION = 1440;
const JPEG_QUALITY = 0.82;

function estimateDataUrlKb(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64Len = commaIdx >= 0 ? dataUrl.length - commaIdx - 1 : dataUrl.length;
  return Math.max(1, Math.round((base64Len * 3) / 4 / 1024));
}

/**
 * Compresses an uploaded, dragged or Ctrl+V-pasted image file client-side
 * to a compact JPEG data URL suitable for IndexedDB storage and instant preview.
 */
export async function compressScreenshotFile(file: File): Promise<ProcessedScreenshot> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Alleen afbeeldingsbestanden (PNG, JPG, WebP) worden ondersteund.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Kon afbeelding niet inlezen.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Kon afbeelding niet decoderen.'));
    el.src = rawDataUrl;
  });

  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round((img.naturalWidth || 800) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || 600) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      dataUrl: rawDataUrl,
      fileName: file.name || 'screenshot.png',
      sizeKb: estimateDataUrlKb(rawDataUrl),
    };
  }

  ctx.fillStyle = '#0f1215';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const compressedUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  const baseName = (file.name || 'screenshot').replace(/\.[^.]+$/, '');
  return {
    dataUrl: compressedUrl,
    fileName: `${baseName}.jpg`,
    sizeKb: estimateDataUrlKb(compressedUrl),
  };
}

/**
 * Captures the live PALFORGE screen in 1 click using modern-screenshot (supports Tailwind v4
 * CSS custom properties and inline SVGs), excluding Radix modal portals marked with
 * `data-feedback-capture-ignore="true"` so only the underlying app UI is captured!
 */
export async function capturePalforgeViewport(): Promise<ProcessedScreenshot> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    throw new Error('Auto-screenshot werkt alleen in de browser.');
  }

  const rootEl = document.getElementById('root') ?? document.body;
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg-canvas').trim() || '#0f1215';

  // Capture only the visible viewport slice cleanly & quickly (never stall on offscreen lazy images or remote font fetches)
  const rawVw = window.innerWidth || 1280;
  const rawVh = window.innerHeight || 800;
  const vw = Math.min(rawVw, MAX_DIMENSION);
  const scale = vw < rawVw ? vw / rawVw : 1;

  const dataUrl = await domToJpeg(rootEl, {
    quality: JPEG_QUALITY,
    backgroundColor: bg,
    width: rawVw,
    height: rawVh,
    scale,
    font: false,
    timeout: 3000,
    style: {
      transform: `translateY(-${window.scrollY}px)`,
      transformOrigin: 'top left',
    },
    filter: (node) => {
      if (node instanceof Element) {
        if (node.getAttribute('data-feedback-capture-ignore') === 'true') return false;
        if (node.closest('[data-feedback-capture-ignore="true"]')) return false;
        if (node instanceof HTMLImageElement) {
          if (!node.complete || node.naturalWidth === 0) return false;
          const rect = node.getBoundingClientRect();
          if (rect.bottom < -120 || rect.top > rawVh + 120) return false;
        }
      }
      return true;
    },
  });

  if (!dataUrl || !dataUrl.startsWith('data:image/')) {
    throw new Error('Auto-screenshot kon niet worden vastgelegd. Gebruik Win+Shift+S en plak met Ctrl+V.');
  }

  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return {
    dataUrl,
    fileName: `palforge-screen-${ts}.jpg`,
    sizeKb: estimateDataUrlKb(dataUrl),
  };
}
