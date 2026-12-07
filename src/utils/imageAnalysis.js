import * as ImageManipulator from 'expo-image-manipulator';
import decodeJpeg from 'jpeg-js/lib/decoder';
import { detectDocument } from './documentDetector';
import { BLUR_THRESHOLD, sharpnessScore } from './sharpness';

// Wide enough to see handwriting strokes on the sheet, small enough to stay fast.
export const ANALYSIS_WIDTH = 180;
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_LOOKUP = (() => {
  const table = new Uint8Array(128);
  for (let i = 0; i < B64.length; i += 1) table[B64.charCodeAt(i)] = i;
  return table;
})();

function base64ToBytes(base64) {
  const clean = base64.replace(/^data:[^,]*,/, '').replace(/[^A-Za-z0-9+/]/g, '');
  const length = Math.floor((clean.length * 3) / 4);
  const bytes = new Uint8Array(length);
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = B64_LOOKUP[clean.charCodeAt(i)];
    const b = B64_LOOKUP[clean.charCodeAt(i + 1)];
    const c = B64_LOOKUP[clean.charCodeAt(i + 2)];
    const d = B64_LOOKUP[clean.charCodeAt(i + 3)];
    if (p < length) bytes[p++] = (a << 2) | (b >> 4);
    if (p < length && i + 2 < clean.length) bytes[p++] = ((b & 15) << 4) | (c >> 2);
    if (p < length && i + 3 < clean.length) bytes[p++] = ((c & 3) << 6) | d;
  }
  return bytes;
}

/**
 * Find the prescription sheet in an image file.
 * @param {string} uri local file URI or data URI
 * @returns {Promise<{ corners: [number, number][]; aspect: number } | null>}
 *   corners normalised to 0..1 of the image; aspect = width / height
 */
export async function detectDocumentInImage(uri) {
  const small = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: ANALYSIS_WIDTH } }],
    { base64: true, compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
  );
  if (!small.base64) return null;
  const decoded = decodeJpeg(base64ToBytes(small.base64), {
    useTArray: true,
    formatAsRGBA: true,
    maxResolutionInMP: 2,
  });
  const found = detectDocument(decoded.data, decoded.width, decoded.height);
  if (!found) return null;
  return { corners: found.corners, aspect: decoded.width / decoded.height };
}

const SHARPNESS_WIDTH = 480;

/**
 * Measures how sharp a photo is.
 * @returns {Promise<{ score: number, blurry: boolean } | null>}
 */
export async function estimateSharpness(uri) {
  const resized = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: SHARPNESS_WIDTH } }],
    { base64: true, compress: 0.92, format: ImageManipulator.SaveFormat.JPEG }
  );
  if (!resized.base64) return null;
  const decoded = decodeJpeg(base64ToBytes(resized.base64), {
    useTArray: true,
    formatAsRGBA: true,
    maxResolutionInMP: 4,
  });
  const score = sharpnessScore(decoded.data, decoded.width, decoded.height);
  return { score, blurry: score < BLUR_THRESHOLD };
}
