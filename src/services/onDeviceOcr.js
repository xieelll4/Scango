import { Platform } from 'react-native';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

/**
 * Reads the text in prescription photos on the phone itself, with the free,
 * open-source Tesseract OCR engine. The photo is never uploaded.
 *
 * The first time, the engine and its English data (a few MB) are downloaded
 * from the public jsDelivr code library and kept on the phone. That request
 * carries no prescription data.
 *
 * Native: the engine runs inside a hidden WebView (OcrHost), so it works in
 * Expo Go without a custom build. Web: it runs in the page.
 */

export const TESSERACT_VERSION = '7.0.0';
export const TESSERACT_SCRIPT = `https://cdn.jsdelivr.net/npm/tesseract.js@${TESSERACT_VERSION}/dist/tesseract.min.js`;

// Wide enough for small print on an A5 slip, small enough to read quickly.
const READ_WIDTH = 1800;
// The first run includes the download, so allow a slow connection.
const TIMEOUT_MS = 150000;
const CACHE_SIZE = 5;

const ENGINE_MISSING =
  'The text reader could not be downloaded. Connect to the internet once so it can be saved on this phone, then try again.';

/** Turns the engine's progress into one 0–1 value and a short label. */
function describeProgress({ status, progress }, page, pageCount) {
  const pageLabel = pageCount > 1 ? ` page ${page + 1} of ${pageCount}` : '';
  if (status === 'recognizing text') {
    return { label: `Reading the photo${pageLabel}`, progress: (page + (progress || 0)) / pageCount };
  }
  return { label: 'Getting the text reader ready', progress: null };
}

async function prepareImage(uri) {
  const result = await manipulateAsync(uri, [{ resize: { width: READ_WIDTH } }], {
    compress: 0.9,
    format: SaveFormat.JPEG,
    base64: true,
  });
  return result.base64 ? `data:image/jpeg;base64,${result.base64}` : result.uri;
}

/* ---------------------------------------------------------------- web --- */

let webWorker = null;
let webReport = null;

function loadWebScript() {
  if (window.Tesseract) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = TESSERACT_SCRIPT;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error(ENGINE_MISSING));
    };
    document.head.appendChild(script);
  });
}

function getWebWorker() {
  if (!webWorker) {
    webWorker = loadWebScript()
      .then(() => window.Tesseract.createWorker('eng', 1, { logger: (message) => webReport?.(message) }))
      .catch((error) => {
        webWorker = null;
        throw error?.message === ENGINE_MISSING ? error : new Error(ENGINE_MISSING);
      });
  }
  return webWorker;
}

async function recognizeOnWeb(image, report) {
  webReport = report;
  try {
    const worker = await getWebWorker();
    const { data } = await worker.recognize(image);
    return { text: data.text || '', confidence: data.confidence ?? 0 };
  } finally {
    webReport = null;
  }
}

/* ------------------------------------------------------------- native --- */

// The page inside the hidden WebView. It loads the engine on the first job.
export const OCR_PAGE_HTML = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body><script>
(function () {
  var send = function (msg) { window.ReactNativeWebView.postMessage(JSON.stringify(msg)); };
  var workerPromise = null;
  var current = null;
  var chain = Promise.resolve();
  function loadScript() {
    if (window.Tesseract) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = ${JSON.stringify(TESSERACT_SCRIPT)};
      s.onload = function () { resolve(); };
      s.onerror = function () { s.remove(); reject(new Error('engine-missing')); };
      document.head.appendChild(s);
    });
  }
  function getWorker() {
    if (!workerPromise) {
      workerPromise = loadScript().then(function () {
        return Tesseract.createWorker('eng', 1, {
          logger: function (m) {
            if (current) send({ type: 'progress', id: current, status: m.status, progress: m.progress });
          }
        });
      }).catch(function () { workerPromise = null; throw new Error('engine-missing'); });
    }
    return workerPromise;
  }
  function run(job) {
    current = job.id;
    return getWorker()
      .then(function (worker) { return worker.recognize(job.image); })
      .then(function (out) {
        send({ type: 'result', id: job.id, text: out.data.text || '', confidence: out.data.confidence || 0 });
      })
      .catch(function (e) { send({ type: 'error', id: job.id, message: String((e && e.message) || e) }); })
      .then(function () { current = null; });
  }
  function onMessage(event) {
    var job;
    try { job = JSON.parse(event.data); } catch (e) { return; }
    if (job && job.type === 'recognize') chain = chain.then(function () { return run(job); });
  }
  window.addEventListener('message', onMessage);
  document.addEventListener('message', onMessage);
  send({ type: 'ready' });
})();
</script></body></html>`;

const hostListeners = new Set();
const pendingJobs = new Map();
let postToPage = null;
let queuedMessages = [];
let hostWanted = false;
let jobCounter = 0;

/** Used by OcrHost, the component that owns the hidden WebView. */
export const ocrBridge = {
  /** Tells the host when it should mount the WebView (after the first job). */
  subscribe(listener) {
    hostListeners.add(listener);
    listener(hostWanted);
    return () => hostListeners.delete(listener);
  },
  /** The page is loaded and can take jobs. */
  attach(post) {
    postToPage = post;
    const waiting = queuedMessages;
    queuedMessages = [];
    waiting.forEach(post);
  },
  detach() {
    postToPage = null;
  },
  /** A message posted by the page. */
  receive(raw) {
    let message;
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    const job = pendingJobs.get(message.id);
    if (!job) return;
    if (message.type === 'progress') {
      job.report(message);
    } else if (message.type === 'result') {
      pendingJobs.delete(message.id);
      job.resolve({ text: message.text, confidence: message.confidence });
    } else if (message.type === 'error') {
      pendingJobs.delete(message.id);
      job.reject(new Error(message.message === 'engine-missing' ? ENGINE_MISSING : 'The photo could not be read. Try again.'));
    }
  },
  /** The WebView failed to load at all. */
  failAll() {
    pendingJobs.forEach((job) => job.reject(new Error(ENGINE_MISSING)));
    pendingJobs.clear();
  },
};

function recognizeOnNative(image, report) {
  if (!hostWanted) {
    hostWanted = true;
    hostListeners.forEach((listener) => listener(true));
  }
  jobCounter += 1;
  const id = `ocr-${jobCounter}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingJobs.delete(id);
      reject(new Error('Reading the photo took too long. Check the connection and try again.'));
    }, TIMEOUT_MS);
    pendingJobs.set(id, {
      report,
      resolve: (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      reject: (error) => {
        clearTimeout(timer);
        reject(error);
      },
    });
    const message = JSON.stringify({ type: 'recognize', id, image });
    if (postToPage) postToPage(message);
    else queuedMessages.push(message);
  });
}

/* ------------------------------------------------------------- shared --- */

// Recent results, so coming back to the Results screen does not read again.
const recent = new Map();

/**
 * Reads every page and returns the joined text with the engine's average
 * confidence (0–100). onProgress gets { label, progress } where progress is
 * 0–1, or null while the reader is getting ready.
 */
export async function recognizeImages(uris, { onProgress } = {}) {
  const list = (Array.isArray(uris) ? uris : [uris]).filter(Boolean);
  if (!list.length) throw new Error('No prescription image was provided.');
  const key = list.join('|');
  if (recent.has(key)) return recent.get(key);

  const texts = [];
  let confidenceSum = 0;
  for (let page = 0; page < list.length; page += 1) {
    const report = (message) => onProgress?.(describeProgress(message, page, list.length));
    onProgress?.({ label: list.length > 1 ? `Preparing page ${page + 1}` : 'Preparing the photo', progress: page / list.length });
    const image = await prepareImage(list[page]);
    const read = Platform.OS === 'web' ? await recognizeOnWeb(image, report) : await recognizeOnNative(image, report);
    texts.push(read.text.trim());
    confidenceSum += read.confidence;
  }

  const result = {
    text: texts.filter(Boolean).join('\n\n'),
    confidence: Math.round(confidenceSum / list.length),
  };
  recent.set(key, result);
  while (recent.size > CACHE_SIZE) recent.delete(recent.keys().next().value);
  return result;
}
