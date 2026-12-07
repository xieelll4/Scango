import { parsePrescriptionText } from '../../src/services/ocrService';
import { ocrBridge, recognizeImages } from '../../src/services/onDeviceOcr';

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  manipulateAsync: jest.fn(async (uri) => ({ uri, base64: `b64-${uri}` })),
}));

// Text as Tesseract returns it from a photo of a printed slip.
const PHOTO_TEXT = `Santa Maria Medical Center
Rizal Avenue, Quezon City
Maria Santos
Date: Mar 14, 2026
Rx
Metformin 500 mg tab
#60
Sig: 1 tab BID with meals
Dr. Ramon Bautista`;

describe('reading camera text', () => {
  test('skips the clinic header and finds the patient on a line of their own', () => {
    const { fields, source } = parsePrescriptionText(PHOTO_TEXT, { source: 'device_ocr', ocrConfidence: 90 });
    expect(source).toBe('device_ocr');
    expect(fields.patientName.value).toBe('Maria Santos');
    expect(fields.drugName.value).toBe('Metformin');
    expect(fields.strength.value).toBe('500 mg');
    expect(fields.dosageForm.value).toBe('Tablet');
    expect(fields.quantity.value).toBe('60');
    expect(fields.date.value).toBe('Mar 14, 2026');
  });

  test('a blurry photo lowers the scores so more fields are checked', () => {
    const clear = parsePrescriptionText(PHOTO_TEXT, { ocrConfidence: 90 }).fields;
    const blurry = parsePrescriptionText(PHOTO_TEXT, { ocrConfidence: 50 }).fields;
    expect(blurry.drugName.confidence).toBeLessThan(clear.drugName.confidence);
    expect(blurry.drugName.confidence).toBeLessThan(70);
  });
});

describe('handwriting copied with Live Text or Google Lens', () => {
  // Typical of a handwritten slip: misspelt drug, shorthand, few labels.
  const HANDWRITTEN = `Pt: Jose Ramirez
Amoxicilin 500mg cap
#21
1 cap TID x7d
Dr. Lim`;

  test('matches a slightly misread medicine name and marks it for checking', () => {
    const { fields } = parsePrescriptionText(HANDWRITTEN);
    expect(fields.drugName.value).toBe('Amoxicillin');
    expect(fields.drugName.confidence).toBeLessThan(90);
    expect(fields.patientName.value).toBe('Jose Ramirez');
    expect(fields.strength.value).toBe('500mg');
    expect(fields.quantity.value).toBe('21');
    expect(fields.frequency.value).toBe('Three times daily (TID)');
  });

  test('allows two slips in a long name, but does not invent a medicine', () => {
    expect(parsePrescriptionText('Losarten 50mg\nonce daily').fields.drugName.value).toBe('Losartan');
    expect(parsePrescriptionText('Please drink plenty of water\nReturn after seven days').fields.drugName.value).toBe('');
  });
});

describe('on-device reader bridge', () => {
  test('mounts the host, sends each page and joins the text', async () => {
    const wanted = [];
    const unsubscribe = ocrBridge.subscribe((value) => wanted.push(value));
    const sent = [];
    // Stands in for the page inside the WebView.
    ocrBridge.attach((raw) => {
      const job = JSON.parse(raw);
      sent.push(job);
      ocrBridge.receive(JSON.stringify({ type: 'progress', id: job.id, status: 'recognizing text', progress: 0.5 }));
      ocrBridge.receive(JSON.stringify({ type: 'result', id: job.id, text: `text of ${job.image}`, confidence: 80 }));
    });

    const progress = [];
    const result = await recognizeImages(['file:///a.jpg', 'file:///b.jpg'], { onProgress: (p) => progress.push(p) });

    expect(wanted).toEqual([false, true]);
    expect(sent.map((job) => job.image)).toEqual(['data:image/jpeg;base64,b64-file:///a.jpg', 'data:image/jpeg;base64,b64-file:///b.jpg']);
    expect(result.text).toBe('text of data:image/jpeg;base64,b64-file:///a.jpg\n\ntext of data:image/jpeg;base64,b64-file:///b.jpg');
    expect(result.confidence).toBe(80);
    expect(progress).toContainEqual({ label: 'Reading the photo page 2 of 2', progress: 0.75 });

    ocrBridge.detach();
    unsubscribe();
  });

  test('explains when the reader cannot be downloaded', async () => {
    ocrBridge.attach((raw) => {
      const job = JSON.parse(raw);
      ocrBridge.receive(JSON.stringify({ type: 'error', id: job.id, message: 'engine-missing' }));
    });
    await expect(recognizeImages(['file:///offline.jpg'])).rejects.toThrow(/could not be downloaded/);
    ocrBridge.detach();
  });
});
