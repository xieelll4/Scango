import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { detectDocument, mapCoverCorners } from '../utils/documentDetector';
import { ANALYSIS_WIDTH, detectDocumentInImage } from '../utils/imageAnalysis';

const WEB_INTERVAL = 120; // ms between analysed video frames
const NATIVE_GAP = 120; // ms pause between native snapshots
const LOST_AFTER_MS = 900; // hide the outline after this long without a match
const MAX_NATIVE_FAILURES = 3;
const SMOOTHING = 0.35; // 0..1, higher follows faster
const HITS_TO_SHOW = 2; // a prescription must be found this many times in a row first

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Follows a sheet of paper in the live camera preview.
 *
 * - Web: samples frames from the <video> element that expo-camera renders.
 * - iOS/Android (Expo Go): there is no frame access, so it takes small silent
 *   snapshots in a loop and analyses them. Slower (a few updates a second),
 *   but the outline is smoothed so it still glides into place.
 *
 * Returns corners in view pixels (TL, TR, BR, BL) or null, plus `pause()`
 * (await it before a real capture) and `resume()`.
 */
export function useDocumentTracking({ enabled, cameraRef, containerRef, viewSize }) {
  const [corners, setCorners] = useState(null);
  const targetRef = useRef(null);
  const currentRef = useRef(null);
  const lastSeenRef = useRef(0);
  const hitsRef = useRef(0);
  const inFlightRef = useRef(null);
  const pausedRef = useRef(false);
  const viewSizeRef = useRef(viewSize);
  useEffect(() => {
    viewSizeRef.current = viewSize;
  }, [viewSize]);

  const report = useCallback((found, sourceW, sourceH) => {
    const { width, height } = viewSizeRef.current || {};
    if (!width || !height) return;
    if (found) {
      // One lucky frame is not enough: show the outline (and allow auto-capture)
      // only once the prescription has been found in a row, or is already shown.
      hitsRef.current += 1;
      if (hitsRef.current < HITS_TO_SHOW && !targetRef.current) return;
      targetRef.current = mapCoverCorners(found, sourceW, sourceH, width, height);
      lastSeenRef.current = Date.now();
    } else {
      hitsRef.current = 0;
      if (Date.now() - lastSeenRef.current > LOST_AFTER_MS) targetRef.current = null;
    }
  }, []);

  // Animation loop: ease the drawn outline toward the latest detection.
  useEffect(() => {
    targetRef.current = null;
    currentRef.current = null;
    if (!enabled) return undefined;
    let frame;
    let cancelled = false;
    let first = true;
    const tick = () => {
      if (cancelled) return;
      const target = targetRef.current;
      const current = currentRef.current;
      if (!target) {
        // Clear anything left over from the previous session on the first frame.
        if (current || first) {
          currentRef.current = null;
          setCorners(null);
        }
      } else if (!current) {
        currentRef.current = target.map((p) => [...p]);
        setCorners(currentRef.current);
      } else {
        let moved = 0;
        const next = current.map(([x, y], i) => {
          const nx = x + (target[i][0] - x) * SMOOTHING;
          const ny = y + (target[i][1] - y) * SMOOTHING;
          moved += Math.abs(nx - x) + Math.abs(ny - y);
          return [nx, ny];
        });
        if (moved > 0.5) {
          currentRef.current = next;
          setCorners(next);
        }
      }
      first = false;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [enabled]);

  // Web: read pixels straight from the preview video.
  useEffect(() => {
    if (!enabled || Platform.OS !== 'web' || typeof document === 'undefined') return undefined;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return undefined;
    const timer = setInterval(() => {
      const root = containerRef.current;
      const video = root && typeof root.querySelector === 'function' ? root.querySelector('video') : null;
      if (!video || video.readyState < 2 || !video.videoWidth) return;
      const width = ANALYSIS_WIDTH;
      const height = Math.max(8, Math.round((width * video.videoHeight) / video.videoWidth));
      canvas.width = width;
      canvas.height = height;
      try {
        context.drawImage(video, 0, 0, width, height);
        const pixels = context.getImageData(0, 0, width, height).data;
        const found = detectDocument(pixels, width, height);
        // Laptop webcams are shown mirrored (scaleX(-1)); mirror the outline to match.
        const transform = window.getComputedStyle(video).transform || '';
        const mirrored = /^matrix\(\s*-1/.test(transform);
        const corners = found
          ? found.corners.map(([x, y]) => [mirrored ? 1 - x : x, y])
          : null;
        report(corners, video.videoWidth, video.videoHeight);
      } catch {
        // A frame can fail while the stream is starting; try again next tick.
      }
    }, WEB_INTERVAL);
    return () => clearInterval(timer);
  }, [enabled, containerRef, report]);

  // Native: silent low-quality snapshots, one at a time.
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return undefined;
    let stopped = false;
    let failures = 0;
    const loop = async () => {
      while (!stopped) {
        const camera = cameraRef.current;
        if (!camera || pausedRef.current) {
          await sleep(300);
          continue;
        }
        let uri = null;
        const job = (async () => {
          const shot = await camera.takePictureAsync({ quality: 0.1, shutterSound: false });
          uri = shot?.uri;
          if (!uri || stopped) return;
          const found = await detectDocumentInImage(uri);
          if (stopped) return;
          // Snapshots match the preview's orientation; aspect is enough for mapping.
          const aspect = found?.aspect || (shot.width && shot.height ? shot.width / shot.height : 0.75);
          report(found ? found.corners : null, aspect * 1000, 1000);
        })();
        inFlightRef.current = job.catch(() => {});
        try {
          await job;
          failures = 0;
        } catch {
          failures += 1;
          if (failures >= MAX_NATIVE_FAILURES) stopped = true;
        } finally {
          inFlightRef.current = null;
          if (uri) FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
        }
        await sleep(NATIVE_GAP);
      }
    };
    // Give the camera a moment to settle before the first snapshot.
    const start = setTimeout(loop, 600);
    return () => {
      stopped = true;
      clearTimeout(start);
    };
  }, [enabled, cameraRef, report]);

  /** Stop taking snapshots and wait for any in-flight one to finish. */
  const pause = useCallback(async () => {
    pausedRef.current = true;
    if (inFlightRef.current) await inFlightRef.current;
  }, []);

  const resume = useCallback(() => {
    pausedRef.current = false;
  }, []);

  return { corners: enabled ? corners : null, pause, resume };
}
