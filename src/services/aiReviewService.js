import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { buildMultipartBody } from '../utils/multipart';

/**
 * EXPO_PUBLIC_AI_API_URL=auto (development): send AI requests to /ai/ on the
 * same Expo server the app was loaded from. metro.config.js forwards them to
 * the AI server on the computer. Works in the browser, on a phone over Wi-Fi,
 * and through `--tunnel`, with no address to type in.
 */
function resolveAiBaseUrl() {
  const configured = process.env.EXPO_PUBLIC_AI_API_URL?.trim() || '';
  if (configured.toLowerCase() !== 'auto') return configured;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/ai/`;
  }
  // e.g. "192.168.1.20:8081" on Wi-Fi, or "abc-anonymous-8081.exp.direct" through the tunnel
  const host = Constants.expoConfig?.hostUri || Constants.expoGoConfig?.debuggerHost || '';
  if (!host) return '';
  const hostname = host.split(':')[0];
  // Tunnel addresses serve HTTPS; a computer on the local network serves plain HTTP.
  const secure = /\.(exp\.direct|ngrok\.io|ngrok-free\.app|ngrok\.app)$/i.test(hostname);
  return `${secure ? 'https' : 'http'}://${host}/ai/`;
}

/** 10.x, 172.16-31.x and 192.168.x: addresses that only exist inside a home/office network. */
const isPrivateNetworkHost = (hostname) =>
  /^10\./.test(hostname) || /^192\.168\./.test(hostname) || /^172\.(1[6-9]|2\d|3[01])\./.test(hostname);

const FIELD_KEYS = [
  'patientName',
  'drugName',
  'strength',
  'dosageForm',
  'frequency',
  'quantity',
  'prescriber',
  'date',
];
const MAX_RESPONSE_LENGTH = 64 * 1024;
// The scan itself (after the server is awake). Gemini usually answers in
// 10-30 s, but the server may retry a stalled reply, so allow two minutes.
const REQUEST_TIMEOUT_MS = 120_000;
// A free Render server that has gone to sleep takes up to about a minute to start.
const WAKE_TIMEOUT_MS = 75_000;
const UPLOAD_MAX_WIDTH = 1600; // enough to read handwriting, small enough to upload fast
const FIELD_LABELS = {
  patientName: 'Patient name',
  drugName: 'Drug name',
  strength: 'Strength',
  dosageForm: 'Dosage form',
  frequency: 'Frequency',
  quantity: 'Quantity',
  prescriber: 'Prescriber',
  date: 'Date',
};
const WARNING_MESSAGES = {
  missing_field: 'No text was confidently found for',
  unreadable_field: 'Text may be unclear for',
  inconsistent_format: 'The extracted format needs checking for',
};
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

const isEnabled = () => process.env.EXPO_PUBLIC_AI_ENABLED === 'true';

const getConfigurationError = () => {
  if (!isEnabled()) return null;

  const apiUrl = resolveAiBaseUrl();
  const uploadNotice = process.env.EXPO_PUBLIC_AI_UPLOAD_NOTICE?.trim();
  if (!apiUrl || !uploadNotice) {
    return 'AI extraction is enabled but the API URL or data-handling notice is missing.';
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(apiUrl);
  } catch {
    return 'The configured AI API URL is invalid.';
  }

  // Plain HTTP is only allowed to this device, or (in development builds only)
  // to a computer on the same private network. Everything else needs HTTPS.
  const localHosts = new Set(['localhost', '127.0.0.1', '10.0.2.2']);
  const devLan = typeof __DEV__ !== 'undefined' && __DEV__ && isPrivateNetworkHost(parsedUrl.hostname);
  if (parsedUrl.protocol !== 'https:' && !(parsedUrl.protocol === 'http:' && (localHosts.has(parsedUrl.hostname) || devLan))) {
    return 'AI image uploads require HTTPS, except for local development endpoints.';
  }

  return null;
};

const getUploadDisclosure = () => process.env.EXPO_PUBLIC_AI_UPLOAD_NOTICE?.trim() || '';

function validateResponse(payload) {
  if (
    !payload ||
    payload.schemaVersion !== 1 ||
    payload.status !== 'completed' ||
    !payload.fields ||
    typeof payload.fields !== 'object' ||
    Array.isArray(payload.fields)
  ) {
    throw new Error('The analysis service returned an unsupported response.');
  }

  const fields = {};
  for (const key of FIELD_KEYS) {
    const field = payload.fields[key];
    if (
      !field ||
      typeof field.value !== 'string' ||
      field.value.length > 2000 ||
      typeof field.confidence !== 'number' ||
      !Number.isFinite(field.confidence) ||
      field.confidence < 0 ||
      field.confidence > 100
    ) {
      throw new Error('The analysis service returned invalid extracted fields.');
    }
    fields[key] = {
      value: field.value,
      confidence: field.confidence,
      edited: false,
    };
  }

  const warnings = payload.warnings ?? [];
  if (
    !Array.isArray(warnings) ||
    warnings.length > 20 ||
    warnings.some(
      (warning) =>
        !warning ||
          !hasOwn(WARNING_MESSAGES, warning.code) ||
          !hasOwn(FIELD_LABELS, warning.field)
    )
  ) {
    throw new Error('The analysis service returned invalid data-quality warnings.');
  }

  const processing = payload.processing;
  if (
    !processing ||
    typeof processing.provider !== 'string' ||
    processing.provider.length > 80 ||
    typeof processing.model !== 'string' ||
    processing.model.length > 80 ||
    typeof processing.completedAt !== 'string' ||
    Number.isNaN(Date.parse(processing.completedAt))
  ) {
    throw new Error('The analysis service returned invalid processing metadata.');
  }

  return {
    fields,
    warnings: warnings.map(
      ({ code, field }) => `${WARNING_MESSAGES[code]} ${FIELD_LABELS[field]}.`
    ),
    isDemo: false,
    aiGenerated: true,
    provider: processing.provider,
    model: processing.model,
    processedAt: processing.completedAt,
  };
}

const MED_TEXT_KEYS = ['drugName', 'rawText', 'strength', 'dosageForm', 'frequency', 'duration', 'quantity'];
const isShortText = (value) => typeof value === 'string' && value.length <= 300;

/**
 * Checks a /api/scan (schema version 2) answer before the app uses it: every
 * medicine, with the fields the review screen shows. Anything unexpected is
 * refused rather than shown.
 */
export function validateScanResponse(payload) {
  if (
    !payload ||
    payload.schemaVersion !== 2 ||
    !['completed', 'no_medications_found'].includes(payload.status) ||
    !payload.prescription ||
    typeof payload.prescription !== 'object'
  ) {
    throw new Error('The analysis service returned an unsupported response.');
  }
  const p = payload.prescription;
  if (!['patientName', 'doctorName', 'date', 'notes'].every((key) => isShortText(p[key]))) {
    throw new Error('The analysis service returned invalid prescription details.');
  }
  if (!Array.isArray(p.medications) || p.medications.length > 20) {
    throw new Error('The analysis service returned an invalid medicine list.');
  }
  for (const med of p.medications) {
    if (
      !med ||
      !MED_TEXT_KEYS.every((key) => isShortText(med[key])) ||
      !['high', 'medium', 'low'].includes(med.confidence) ||
      !Array.isArray(med.uncertainParts) ||
      !med.uncertainParts.every((part) => MED_TEXT_KEYS.includes(part))
    ) {
      throw new Error('The analysis service returned an invalid medicine.');
    }
  }
  const processing = payload.processing;
  if (
    !processing ||
    !isShortText(processing.provider) ||
    !isShortText(processing.model) ||
    typeof processing.completedAt !== 'string' ||
    Number.isNaN(Date.parse(processing.completedAt))
  ) {
    throw new Error('The analysis service returned invalid processing metadata.');
  }
  if (payload.status === 'no_medications_found') {
    throw new Error('No medicines could be read in this photo. Retake it closer, flat and in good light, with the whole prescription in the frame.');
  }
  return {
    prescription: {
      patientName: p.patientName,
      doctorName: p.doctorName,
      date: p.date,
      notes: p.notes,
      medications: p.medications.map((med) => ({
        ...Object.fromEntries(MED_TEXT_KEYS.map((key) => [key, med[key]])),
        confidence: med.confidence,
        uncertainParts: [...med.uncertainParts],
      })),
    },
    provider: processing.provider,
    model: processing.model,
    processedAt: processing.completedAt,
  };
}

async function prepareUpload(uri) {
  // Shrink and re-encode as JPEG: keeps uploads small and drops photo metadata (location, device).
  try {
    const result = await manipulateAsync(uri, [{ resize: { width: UPLOAD_MAX_WIDTH } }], {
      compress: 0.8,
      format: SaveFormat.JPEG,
    });
    return result.uri;
  } catch {
    return uri;
  }
}

const MAX_PAGES = 5;

/**
 * The upload body and its Content-Type header. The browser gets a normal
 * FormData. On phones the photo bytes are read and the multipart body is built
 * by hand: Expo's fetch rejects React Native's { uri, name, type } form parts
 * ("Unsupported FormDataPart implementation").
 */
async function createUploadBody(sourceUris) {
  const pages = [];
  for (const [index, sourceUri] of sourceUris.slice(0, MAX_PAGES).entries()) {
    pages.push({ uri: await prepareUpload(sourceUri), name: `prescription-page-${index + 1}.jpg` });
  }

  if (Platform.OS === 'web') {
    const formData = new FormData();
    for (const page of pages) {
      const imageResponse = await fetch(page.uri);
      if (!imageResponse.ok) throw new Error('The selected image could not be prepared for upload.');
      formData.append('image', await imageResponse.blob(), page.name);
    }
    return { body: formData, contentType: null }; // the browser adds the boundary itself
  }

  const files = [];
  for (const page of pages) {
    let bytes;
    try {
      bytes = await new File(page.uri).bytes();
    } catch {
      throw new Error('The photo could not be read for upload. Try taking it again.');
    }
    if (!bytes?.length) throw new Error('The photo could not be read for upload. Try taking it again.');
    files.push({ field: 'image', filename: page.name, type: 'image/jpeg', bytes });
  }
  return buildMultipartBody(files);
}

/**
 * Uploads the pages to the AI server and returns its parsed JSON answer.
 * @param {string} path  relative endpoint path, e.g. 'api/scan'
 * @param {string | string[]} uriOrPages one image, or the pages of one prescription
 */
async function uploadPages(path, uriOrPages, { consent = false, onStage } = {}) {
  const stage = (name) => {
    try {
      onStage?.(name);
    } catch {
      // A progress display must never break the scan.
    }
  };
  if (!consent) throw new Error('Explicit consent is required before uploading a prescription image.');
  const uris = (Array.isArray(uriOrPages) ? uriOrPages : [uriOrPages]).filter(Boolean);
  if (!uris.length) throw new Error('No prescription image was provided.');

  const configurationError = getConfigurationError();
  if (configurationError) throw new Error(configurationError);

  stage('preparing');
  const upload = await createUploadBody(uris);
  // Wake the server first, so the scan's own time limit is not used up by a cold start.
  stage('waking');
  await waitForServer();
  stage('reading');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    // Relative path, so a base like ".../ai/" keeps its prefix.
    const base = resolveAiBaseUrl().replace(/\/?$/, '/');
    const endpoint = new URL(path, base).toString();
    const token = process.env.EXPO_PUBLIC_AI_API_TOKEN?.trim();
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (upload.contentType) headers['Content-Type'] = upload.contentType;
    const response = await fetch(endpoint, {
      method: 'POST',
      body: upload.body,
      headers,
      signal: controller.signal,
    });

    if (!response.ok) {
      // Our server's errors carry a plain-language message (e.g. "Today's free
      // Gemini limit has been used up"); show it when there is one.
      const serverMessage = await response
        .json()
        .then((body) => body?.error?.message)
        .catch(() => null);
      if (typeof serverMessage === 'string' && serverMessage.trim() && serverMessage.length <= 300) {
        throw new Error(serverMessage.trim());
      }
      if (response.status === 503) {
        throw new Error('The AI provider is not configured on the backend. No analysis was produced.');
      }
      if (response.status === 401) {
        throw new Error('The AI server refused the app’s access token. Check EXPO_PUBLIC_AI_API_TOKEN.');
      }
      if (response.status === 429) {
        throw new Error('Too many scans in a short time. Wait a minute and try again.');
      }
      if (response.status === 413) {
        throw new Error('This image is too large to analyse. Try a closer, smaller photo.');
      }
      if (response.status === 422) {
        throw new Error('The text on this image could not be read. Try a clearer photo. No results were saved.');
      }
      throw new Error('The analysis service could not process this image. No results were saved.');
    }

    const responseText = await response.text();
    if (responseText.length > MAX_RESPONSE_LENGTH) {
      throw new Error('The analysis service returned an oversized response.');
    }

    let payload;
    try {
      payload = JSON.parse(responseText);
    } catch {
      throw new Error('The analysis service returned invalid data.');
    }

    return payload;
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('Reading the prescription took too long. The AI service may be busy; tap Try again. No results were saved.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * A free online server sleeps when unused and takes up to a minute to wake.
 * Pinging /health when the scan screen opens wakes it while the user lines up
 * the photo. No photo or token is sent. At most once every 5 minutes.
 */
let lastWakeAt = 0;
let awakeUntil = 0;

function healthUrl() {
  const base = resolveAiBaseUrl().replace(/\/?$/, '/');
  return new URL('health', base).toString();
}

/**
 * Waits until the server answers /health (it may be starting up), at most
 * WAKE_TIMEOUT_MS. Never throws: if it is still not up, the scan itself reports it.
 */
async function waitForServer() {
  if (Date.now() < awakeUntil) return true;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WAKE_TIMEOUT_MS);
  try {
    const response = await fetch(healthUrl(), { signal: controller.signal });
    if (response.ok) {
      awakeUntil = Date.now() + 5 * 60_000; // Render sleeps after 15 idle minutes
      return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function wakeServer() {
  if (!isEnabled() || getConfigurationError()) return;
  const now = Date.now();
  if (now - lastWakeAt < 5 * 60_000) return;
  lastWakeAt = now;
  try {
    fetch(healthUrl())
      .then((response) => {
        if (response.ok) awakeUntil = Date.now() + 5 * 60_000;
      })
      .catch(() => {});
  } catch {
    // Waking up is only a head start; the scan itself still works without it.
  }
}

/** The older one-medicine reading (first medicine only). */
async function analyzePrescription(uriOrPages, options) {
  return validateResponse(await uploadPages('v1/prescriptions/analyze', uriOrPages, options));
}

/** Every medicine on the prescription (POST /api/scan). */
async function scanPrescription(uriOrPages, options) {
  return validateScanResponse(await uploadPages('api/scan', uriOrPages, options));
}

export const aiReviewService = {
  scanPrescription,
  isEnabled,
  getConfigurationError,
  getUploadDisclosure,
  analyzePrescription,
  wakeServer,
};
