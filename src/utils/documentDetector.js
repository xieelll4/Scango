/**
 * Lightweight document finder that runs in plain JavaScript (web and native).
 *
 * A prescription is usually a light sheet of paper on a darker surface, so we:
 *   1. convert a small frame to luminance and blur it slightly,
 *   2. split light from dark with Otsu's threshold,
 *   3. keep the largest light region that does not fill the whole frame,
 *   4. take its four extreme points as the corners of the sheet.
 *
 * A bright patch is not enough (windows, lamps, white walls and shirts are
 * bright too), so the region must also pass these checks:
 *   5. it looks like paper: white or off-white, not strongly coloured,
 *   6. it is a whole sheet: it does not run off two or more sides of the picture,
 *   7. it has a paper-like shape: four sensible corners and angles,
 *   8. it has writing on it: dark strokes inside it, spread over several lines.
 *
 * Corners come back normalised to 0..1 of the analysed frame, in the order
 * top-left, top-right, bottom-right, bottom-left. Returns null when no
 * believable prescription is found.
 */

const MIN_AREA = 0.08; // the sheet should cover at least 8% of the frame
const MAX_AREA = 0.94; // ...and must not simply be the whole frame
const MIN_FILL = 0.72; // region area vs. its quadrilateral: rectangles fill well
const MAX_SATURATION = 0.35; // paper is white/off-white, even under warm light
const EDGE_TOUCH = 0.12; // a side counts as touched when this share of it is the region
const MIN_ANGLE = 50; // degrees: corners of a sheet seen at an angle
const MAX_ANGLE = 130;
const MAX_ASPECT = 2.6; // long side / short side
const INK_CONTRAST = 22; // a pixel this much darker than the paper around it is ink
const MIN_INK = 0.008; // share of the inside of the sheet covered by ink
const MAX_INK = 0.4; // more than this is a dark picture, not writing on paper
const INK_BANDS = 6; // the inside is split into horizontal bands...
const MIN_INK_BANDS = 3; // ...and ink must show up in at least half of them (header, medicines, signature)

function toLuminance(rgba, width, height) {
  const size = width * height;
  const lum = new Uint8ClampedArray(size);
  for (let i = 0, p = 0; i < size; i += 1, p += 4) {
    lum[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
  }
  return lum;
}

function boxBlur(src, width, height) {
  const out = new Uint8ClampedArray(src.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          sum += src[yy * width + xx];
          count += 1;
        }
      }
      out[y * width + x] = sum / count;
    }
  }
  return out;
}

function otsu(lum) {
  const hist = new Array(256).fill(0);
  for (let i = 0; i < lum.length; i += 1) hist[lum[i]] += 1;
  const total = lum.length;
  let sumAll = 0;
  for (let t = 0; t < 256; t += 1) sumAll += t * hist[t];
  let sumB = 0;
  let weightB = 0;
  let best = 0;
  let threshold = 127;
  for (let t = 0; t < 256; t += 1) {
    weightB += hist[t];
    if (!weightB) continue;
    const weightF = total - weightB;
    if (!weightF) break;
    sumB += t * hist[t];
    const meanB = sumB / weightB;
    const meanF = (sumAll - sumB) / weightF;
    const between = weightB * weightF * (meanB - meanF) * (meanB - meanF);
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

function polygonArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) / 2;
}

/**
 * @param {Uint8Array | Uint8ClampedArray} rgba  RGBA pixels
 * @param {number} width
 * @param {number} height
 * @returns {{ corners: [number, number][]; confidence: number } | null}
 */
export function detectDocument(rgba, width, height) {
  if (!rgba || width < 8 || height < 8) return null;
  const lum = boxBlur(toLuminance(rgba, width, height), width, height);
  const threshold = otsu(lum);

  // Not enough contrast between paper and background to trust a split.
  let lightSum = 0;
  let lightCount = 0;
  let darkSum = 0;
  let darkCount = 0;
  for (let i = 0; i < lum.length; i += 1) {
    if (lum[i] > threshold) {
      lightSum += lum[i];
      lightCount += 1;
    } else {
      darkSum += lum[i];
      darkCount += 1;
    }
  }
  if (!lightCount || !darkCount) return null;
  if (lightSum / lightCount - darkSum / darkCount < 28) return null;

  const size = width * height;
  const labels = new Int32Array(size);
  const stack = new Int32Array(size);
  let bestLabel = 0;
  let bestCount = 0;
  let label = 0;

  for (let start = 0; start < size; start += 1) {
    if (labels[start] || lum[start] <= threshold) continue;
    label += 1;
    let top = 0;
    stack[top++] = start;
    labels[start] = label;
    let count = 0;
    while (top) {
      const index = stack[--top];
      count += 1;
      const x = index % width;
      const y = (index - x) / width;
      if (x > 0) {
        const n = index - 1;
        if (!labels[n] && lum[n] > threshold) { labels[n] = label; stack[top++] = n; }
      }
      if (x < width - 1) {
        const n = index + 1;
        if (!labels[n] && lum[n] > threshold) { labels[n] = label; stack[top++] = n; }
      }
      if (y > 0) {
        const n = index - width;
        if (!labels[n] && lum[n] > threshold) { labels[n] = label; stack[top++] = n; }
      }
      if (y < height - 1) {
        const n = index + width;
        if (!labels[n] && lum[n] > threshold) { labels[n] = label; stack[top++] = n; }
      }
    }
    if (count > bestCount) {
      bestCount = count;
      bestLabel = label;
    }
  }

  const coverage = bestCount / size;
  if (coverage < MIN_AREA || coverage > MAX_AREA) return null;

  // Extreme points of the region along the two diagonals give the corners.
  let tl = null;
  let tr = null;
  let br = null;
  let bl = null;
  let minSum = Infinity;
  let maxSum = -Infinity;
  let minDiff = Infinity;
  let maxDiff = -Infinity;
  for (let index = 0; index < size; index += 1) {
    if (labels[index] !== bestLabel) continue;
    const x = index % width;
    const y = (index - x) / width;
    const sum = x + y;
    const diff = x - y;
    if (sum < minSum) { minSum = sum; tl = [x, y]; }
    if (sum > maxSum) { maxSum = sum; br = [x + 1, y + 1]; }
    if (diff > maxDiff) { maxDiff = diff; tr = [x + 1, y]; }
    if (diff < minDiff) { minDiff = diff; bl = [x, y + 1]; }
  }
  const corners = [tl, tr, br, bl];
  const quadArea = polygonArea(corners);
  if (!quadArea) return null;
  const fill = bestCount / quadArea;
  if (fill < MIN_FILL) return null;

  if (!looksLikePaper(rgba, labels, bestLabel)) return null;
  if (touchedSides(labels, bestLabel, width, height) >= 2) return null;
  if (!paperShaped(corners)) return null;
  const ink = inkInside(toLuminance(rgba, width, height), width, height, corners);
  if (!ink) return null;

  return {
    corners: corners.map(([x, y]) => [x / width, y / height]),
    confidence: Math.min(1, fill),
    ink,
  };
}

/** White or off-white: low average colour saturation over the region. */
function looksLikePaper(rgba, labels, regionLabel) {
  let total = 0;
  let count = 0;
  for (let i = 0, p = 0; i < labels.length; i += 1, p += 4) {
    if (labels[i] !== regionLabel) continue;
    const max = Math.max(rgba[p], rgba[p + 1], rgba[p + 2]);
    const min = Math.min(rgba[p], rgba[p + 1], rgba[p + 2]);
    total += max ? (max - min) / max : 0;
    count += 1;
  }
  return count > 0 && total / count <= MAX_SATURATION;
}

/** How many sides of the picture the region runs off (a ceiling, a window, a wall). */
function touchedSides(labels, regionLabel, width, height) {
  const share = (length, at) => {
    let hits = 0;
    for (let i = 0; i < length; i += 1) if (labels[at(i)] === regionLabel) hits += 1;
    return hits / length;
  };
  return [
    share(width, (i) => i), // top
    share(width, (i) => (height - 1) * width + i), // bottom
    share(height, (i) => i * width), // left
    share(height, (i) => i * width + width - 1), // right
  ].filter((value) => value > EDGE_TOUCH).length;
}

/** Four sensible corners: convex, no very sharp or very flat angles, not a thin strip. */
function paperShaped(corners) {
  let sign = 0;
  for (let i = 0; i < 4; i += 1) {
    const [px, py] = corners[(i + 3) % 4];
    const [cx, cy] = corners[i];
    const [nx, ny] = corners[(i + 1) % 4];
    const ax = px - cx;
    const ay = py - cy;
    const bx = nx - cx;
    const by = ny - cy;
    const lengths = Math.hypot(ax, ay) * Math.hypot(bx, by);
    if (!lengths) return false;
    const cross = ax * by - ay * bx;
    if (cross === 0 || (sign && Math.sign(cross) !== sign)) return false; // not convex
    sign = Math.sign(cross);
    const angle = (Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / lengths))) * 180) / Math.PI;
    if (angle < MIN_ANGLE || angle > MAX_ANGLE) return false;
  }
  const side = (a, b) => Math.hypot(corners[a][0] - corners[b][0], corners[a][1] - corners[b][1]);
  const across = (side(0, 1) + side(2, 3)) / 2;
  const down = (side(1, 2) + side(3, 0)) / 2;
  const shortSide = Math.min(across, down);
  return shortSide > 0 && Math.max(across, down) / shortSide <= MAX_ASPECT;
}

/**
 * Writing on the sheet: inside it (away from its edges), pixels clearly darker
 * than the brightest paper next to them. Gentle shadows don't count, because
 * the paper around a shadowed pixel is shadowed too. Returns the share of ink,
 * or 0 when there is too little, too much, or it sits in one blob.
 */
function inkInside(lum, width, height, corners) {
  // Shrink the sheet toward its centre so its own edges aren't counted as ink.
  const cx = corners.reduce((sum, c) => sum + c[0], 0) / 4;
  const cy = corners.reduce((sum, c) => sum + c[1], 0) / 4;
  const inner = corners.map(([x, y]) => [cx + (x - cx) * 0.8, cy + (y - cy) * 0.8]);
  const inside = (x, y) => {
    let sign = 0;
    for (let i = 0; i < 4; i += 1) {
      const [x1, y1] = inner[i];
      const [x2, y2] = inner[(i + 1) % 4];
      const cross = (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1);
      if (cross !== 0) {
        if (sign && Math.sign(cross) !== sign) return false;
        sign = Math.sign(cross);
      }
    }
    return true;
  };

  const ys = inner.map((c) => c[1]);
  const top = Math.max(2, Math.floor(Math.min(...ys)));
  const bottom = Math.min(height - 3, Math.ceil(Math.max(...ys)));
  const xs = inner.map((c) => c[0]);
  const left = Math.max(2, Math.floor(Math.min(...xs)));
  const right = Math.min(width - 3, Math.ceil(Math.max(...xs)));
  if (bottom <= top || right <= left) return 0;

  // Brightest pixel in each 5x5 neighbourhood = the paper around that pixel.
  // Done in two passes (5 across, then 5 down) instead of 25 reads per pixel.
  const boxW = right - left + 1;
  const boxH = bottom - top + 5;
  const across = new Uint8ClampedArray(boxW * boxH);
  for (let row = 0; row < boxH; row += 1) {
    const base = (top - 2 + row) * width;
    for (let col = 0; col < boxW; col += 1) {
      const at = base + left + col;
      let max = lum[at - 2];
      if (lum[at - 1] > max) max = lum[at - 1];
      if (lum[at] > max) max = lum[at];
      if (lum[at + 1] > max) max = lum[at + 1];
      if (lum[at + 2] > max) max = lum[at + 2];
      across[row * boxW + col] = max;
    }
  }

  const bands = new Array(INK_BANDS).fill(0);
  let pixels = 0;
  let inkPixels = 0;
  for (let y = top; y <= bottom; y += 1) {
    const row = y - top + 2;
    for (let x = left; x <= right; x += 1) {
      if (!inside(x + 0.5, y + 0.5)) continue;
      pixels += 1;
      const col = x - left;
      let paper = across[(row - 2) * boxW + col];
      for (let d = -1; d <= 2; d += 1) {
        const value = across[(row + d) * boxW + col];
        if (value > paper) paper = value;
      }
      if (paper - lum[y * width + x] >= INK_CONTRAST) {
        inkPixels += 1;
        bands[Math.min(INK_BANDS - 1, Math.floor(((y - top) / (bottom - top + 1)) * INK_BANDS))] += 1;
      }
    }
  }
  if (!pixels) return 0;
  const share = inkPixels / pixels;
  if (share < MIN_INK || share > MAX_INK) return 0;
  const bandsWithInk = bands.filter((count) => count >= Math.max(2, inkPixels * 0.04)).length;
  return bandsWithInk >= MIN_INK_BANDS ? share : 0;
}

/** Axis-aligned bounds of normalised corners, padded and clamped to 0..1. */
export function cornersBounds(corners, pad = 0.01) {
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  const x0 = Math.max(0, Math.min(...xs) - pad);
  const y0 = Math.max(0, Math.min(...ys) - pad);
  const x1 = Math.min(1, Math.max(...xs) + pad);
  const y1 = Math.min(1, Math.max(...ys) + pad);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/**
 * Map corners from a source frame (e.g. camera image) into a view that shows
 * it with "cover" scaling, as camera previews do. Returns view pixels.
 */
export function mapCoverCorners(corners, sourceW, sourceH, viewW, viewH) {
  const scale = Math.max(viewW / sourceW, viewH / sourceH);
  const drawnW = sourceW * scale;
  const drawnH = sourceH * scale;
  const offsetX = (viewW - drawnW) / 2;
  const offsetY = (viewH - drawnH) / 2;
  return corners.map(([x, y]) => [offsetX + x * drawnW, offsetY + y * drawnH]);
}
