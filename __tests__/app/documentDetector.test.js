/**
 * The camera's prescription finder, on pictures built like real camera frames
 * at the size the app analyses (180 px wide). It must find a written sheet,
 * and must NOT fire on bright things that are not a prescription.
 */
import decodeJpeg from 'jpeg-js/lib/decoder';
import { detectDocument } from '../../src/utils/documentDetector';
import { ANALYSIS_WIDTH } from '../../src/utils/imageAnalysis';

const fs = require('fs');
const path = require('path');

jest.mock('expo-image-manipulator', () => ({}));

const W = ANALYSIS_WIDTH;
const H = 240;
const TABLE = [92, 64, 44]; // brown wooden table
const PAPER = [236, 234, 228];
const INK = [40, 45, 70];

function frame(color = TABLE) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i += 1) data.set([...color, 255], i * 4);
  // A little camera noise, so nothing is perfectly flat.
  let seed = 7;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const n = (seed % 9) - 4;
    data[i] += n;
    data[i + 1] += n;
    data[i + 2] += n;
  }
  return data;
}

function rect(data, x0, y0, x1, y1, color) {
  for (let y = Math.max(0, y0); y < Math.min(H, y1); y += 1) {
    for (let x = Math.max(0, x0); x < Math.min(W, x1); x += 1) data.set(color, (y * W + x) * 4);
  }
}

/** Handwriting-like lines: short dark "words" with gaps. */
function writing(data, x0, y0, x1, y1, color = INK) {
  for (let y = y0 + 6; y < y1 - 6; y += 9) {
    let x = x0 + 6;
    let word = 0;
    while (x < x1 - 10) {
      const length = 5 + ((word * 7 + y) % 9);
      rect(data, x, y, Math.min(x + length, x1 - 6), y + 2, color);
      x += length + 4;
      word += 1;
    }
  }
}

/** Draws a JPEG into a box of the frame (area-averaged, like a resized camera frame). */
function placeJpeg(data, file, x0, y0, boxW) {
  const img = decodeJpeg(fs.readFileSync(file), { useTArray: true, formatAsRGBA: true });
  const boxH = Math.round((boxW * img.height) / img.width);
  for (let y = 0; y < boxH; y += 1) {
    for (let x = 0; x < boxW; x += 1) {
      const sx0 = Math.floor((x * img.width) / boxW);
      const sx1 = Math.max(sx0 + 1, Math.floor(((x + 1) * img.width) / boxW));
      const sy0 = Math.floor((y * img.height) / boxH);
      const sy1 = Math.max(sy0 + 1, Math.floor(((y + 1) * img.height) / boxH));
      const sum = [0, 0, 0];
      let n = 0;
      for (let sy = sy0; sy < sy1; sy += 1) {
        for (let sx = sx0; sx < sx1; sx += 1) {
          const p = (sy * img.width + sx) * 4;
          sum[0] += img.data[p];
          sum[1] += img.data[p + 1];
          sum[2] += img.data[p + 2];
          n += 1;
        }
      }
      if (y0 + y < H && x0 + x < W) data.set(sum.map((v) => v / n), ((y0 + y) * W + x0 + x) * 4);
    }
  }
  return boxH;
}

const SAMPLE = path.join(__dirname, '../../server/eval/samples/sample-rx-1.jpg');

describe('finds a real prescription', () => {
  test('the sample prescription photo lying on a table', () => {
    const data = frame();
    const boxH = placeJpeg(data, SAMPLE, 30, 40, 120);
    const found = detectDocument(data, W, H);
    expect(found).not.toBeNull();
    // The outline sits on the sheet.
    const [tl, , br] = found.corners;
    expect(tl[0]).toBeCloseTo(30 / W, 1);
    expect(tl[1]).toBeCloseTo(40 / H, 1);
    expect(br[0]).toBeCloseTo(150 / W, 1);
    expect(br[1]).toBeCloseTo((40 + boxH) / H, 1);
  });

  test('a handwritten sheet, also when it is small in the picture', () => {
    const big = frame();
    rect(big, 25, 30, 155, 210, PAPER);
    writing(big, 25, 30, 155, 210);
    expect(detectDocument(big, W, H)).not.toBeNull();

    const small = frame();
    rect(small, 55, 70, 125, 165, PAPER);
    writing(small, 55, 70, 125, 165);
    expect(detectDocument(small, W, H)).not.toBeNull();
  });

  test('a sheet under warm indoor light (yellowish paper)', () => {
    const data = frame([70, 52, 40]);
    rect(data, 25, 30, 155, 210, [232, 204, 166]);
    writing(data, 25, 30, 155, 210, [60, 50, 45]);
    expect(detectDocument(data, W, H)).not.toBeNull();
  });
});

describe('does not fire on things that are not a prescription', () => {
  test('a blank sheet of paper (nothing to read)', () => {
    const data = frame();
    rect(data, 25, 30, 155, 210, PAPER);
    expect(detectDocument(data, W, H)).toBeNull();
  });

  test('a bright window or screen glow inside the picture', () => {
    const data = frame([60, 62, 66]);
    rect(data, 40, 30, 140, 150, [250, 250, 252]);
    expect(detectDocument(data, W, H)).toBeNull();
  });

  test('a bright ceiling or sky running off the edges of the picture', () => {
    const data = frame([70, 70, 75]);
    rect(data, 0, 0, W, 120, [235, 238, 240]);
    writing(data, 0, 0, W, 120, [120, 120, 125]); // wires, beams, clouds…
    expect(detectDocument(data, W, H)).toBeNull();
  });

  test('a yellow wall or sticky note, even with marks on it', () => {
    const data = frame();
    rect(data, 25, 30, 155, 210, [245, 215, 70]);
    writing(data, 25, 30, 155, 210);
    expect(detectDocument(data, W, H)).toBeNull();
  });

  test('a white box or shirt with one logo on it', () => {
    const data = frame();
    rect(data, 25, 30, 155, 210, PAPER);
    rect(data, 70, 100, 110, 130, [30, 30, 30]); // one dark blob, not lines of writing
    expect(detectDocument(data, W, H)).toBeNull();
  });

  test('a thin bright strip (a fluorescent tube, a door edge)', () => {
    const data = frame();
    rect(data, 20, 100, 160, 130, PAPER);
    writing(data, 20, 100, 160, 130);
    expect(detectDocument(data, W, H)).toBeNull();
  });

  test('a dark room or a plain table', () => {
    expect(detectDocument(frame([20, 20, 22]), W, H)).toBeNull();
    expect(detectDocument(frame(), W, H)).toBeNull();
  });
});
