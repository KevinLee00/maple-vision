export type Rect = { x: number; y: number; w: number; h: number };

const MAX_PIXELS = 6_500_000;

export function planImage(width: number, height: number, crop: Rect | null) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    throw new Error('The source has no usable image.');
  }
  const rect = crop ?? { x: 0, y: 0, w: width, h: height };
  if (!Object.values(rect).every(Number.isFinite) || rect.w <= 0 || rect.h <= 0) {
    throw new Error('Invalid tooltip crop.');
  }
  const x = Math.max(0, Math.floor(rect.x));
  const y = Math.max(0, Math.floor(rect.y));
  const w = Math.min(width, Math.ceil(rect.x + rect.w)) - x;
  const h = Math.min(height, Math.ceil(rect.y + rect.h)) - y;
  if (w < 1 || h < 1) throw new Error('The tooltip crop is outside the source image.');
  const scale = Math.min(crop ? 3 : 1, Math.sqrt(MAX_PIXELS / (w * h)));
  const outputWidth = Math.max(1, Math.floor(w * scale));
  return {
    rect: { x, y, w, h },
    width: Math.min(MAX_PIXELS, outputWidth),
    height: Math.max(1, Math.min(Math.floor(MAX_PIXELS / outputWidth), Math.floor(h * scale))),
  };
}

export function drawCrop(source: CanvasImageSource, rect: Rect, width = rect.w, height = rect.h) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas rendering is unavailable.');
  context.imageSmoothingEnabled = false;
  context.drawImage(source, rect.x, rect.y, rect.w, rect.h, 0, 0, width, height);
  return canvas;
}

export function preprocessImage(source: CanvasImageSource, width: number, height: number, crop: Rect | null) {
  const plan = planImage(width, height, crop);
  return { image: drawCrop(source, plan.rect, plan.width, plan.height), rect: plan.rect };
}
