/**
 * Image sharpness from the variance of the Laplacian (a standard focus
 * measure): crisp text has strong, sudden edges; a blurry photo doesn't.
 * Only the middle of the image is measured, where the prescription usually is.
 */

/** @returns {number} higher is sharper; ~0 for a flat or very blurry image */
export function sharpnessScore(rgba, width, height) {
  const x0 = Math.floor(width * 0.15);
  const x1 = Math.ceil(width * 0.85);
  const y0 = Math.floor(height * 0.15);
  const y1 = Math.ceil(height * 0.85);
  const gray = new Float32Array(width * height);
  for (let i = 0, p = 0; i < gray.length; i += 1, p += 4) {
    gray[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
  }
  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = Math.max(1, y0); y < Math.min(height - 1, y1); y += 1) {
    for (let x = Math.max(1, x0); x < Math.min(width - 1, x1); x += 1) {
      const i = y * width + x;
      const lap = gray[i - width] + gray[i + width] + gray[i - 1] + gray[i + 1] - 4 * gray[i];
      sum += lap;
      sumSq += lap * lap;
      count += 1;
    }
  }
  if (!count) return 0;
  const mean = sum / count;
  return sumSq / count - mean * mean;
}

// Below this the text is likely too soft to read reliably (measured at 480 px wide).
export const BLUR_THRESHOLD = 80;
