/**
 * Keeps prescription photos with their records.
 *
 * Camera and gallery images live in temporary locations (cache files on
 * phones, blob: URLs on web) that disappear later. When a record is saved, its
 * pages are shrunk and copied here:
 * - iOS/Android: the app's documents folder (`scans/`), which the OS keeps.
 * - Web: IndexedDB, referenced as `photo://<key>` and turned back into an
 *   image with resolvePhoto().
 */
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

const MAX_WIDTH = 1600;
const WEB_SCHEME = 'photo://';
const DB_NAME = 'prescription-reader-photos';
const STORE = 'photos';

// ----- IndexedDB (web) --------------------------------------------------------

let dbPromise = null;
function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  return dbPromise;
}

async function idb(mode, run) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = run(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = () => reject(tx.error);
  });
}

// ----- Public API -------------------------------------------------------------

const scanDir = () => `${FileSystem.documentDirectory}scans/`;
export const isStoredPhoto = (uri) =>
  typeof uri === 'string' && (uri.startsWith(WEB_SCHEME) || (Platform.OS !== 'web' && uri.startsWith(scanDir())));

async function shrink(uri, base64) {
  return manipulateAsync(uri, [{ resize: { width: MAX_WIDTH } }], {
    compress: 0.78,
    format: SaveFormat.JPEG,
    base64,
  });
}

/** Copies a record's pages into permanent storage; returns the new URIs. */
export async function persistPhotos(uris, recordId) {
  const result = [];
  for (const [index, uri] of (uris || []).entries()) {
    if (!uri) continue;
    if (isStoredPhoto(uri)) {
      result.push(uri);
      continue;
    }
    const key = `${recordId}-${index}-${Date.now().toString(36)}`;
    try {
      if (Platform.OS === 'web') {
        const small = await shrink(uri, true);
        await idb('readwrite', (store) => store.put(`data:image/jpeg;base64,${small.base64}`, key));
        result.push(WEB_SCHEME + key);
      } else {
        await FileSystem.makeDirectoryAsync(scanDir(), { intermediates: true }).catch(() => {});
        const small = await shrink(uri, false);
        const target = `${scanDir()}${key}.jpg`;
        await FileSystem.moveAsync({ from: small.uri, to: target });
        result.push(target);
      }
    } catch {
      // Keep the original reference rather than lose the page.
      result.push(uri);
    }
  }
  return result;
}

/** Turns a stored reference into something <Image> can show. */
export async function resolvePhoto(uri) {
  if (!uri || !uri.startsWith(WEB_SCHEME)) return uri;
  try {
    return (await idb('readonly', (store) => store.get(uri.slice(WEB_SCHEME.length)))) || null;
  } catch {
    return null;
  }
}

/** The photo as a data: URI, for backups and PDFs. */
export async function photoToDataUri(uri) {
  if (!uri) return null;
  if (uri.startsWith('data:')) return uri;
  if (uri.startsWith(WEB_SCHEME)) return resolvePhoto(uri);
  if (Platform.OS === 'web') {
    try {
      const small = await shrink(uri, true);
      return `data:image/jpeg;base64,${small.base64}`;
    } catch {
      return null;
    }
  }
  try {
    const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    return `data:image/jpeg;base64,${base64}`;
  } catch {
    return null;
  }
}

/** Stores a data: URI from a backup and returns its new reference. */
export async function photoFromDataUri(dataUri, key) {
  if (typeof dataUri !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(dataUri)) return null;
  if (Platform.OS === 'web') {
    await idb('readwrite', (store) => store.put(dataUri, key));
    return WEB_SCHEME + key;
  }
  await FileSystem.makeDirectoryAsync(scanDir(), { intermediates: true }).catch(() => {});
  const target = `${scanDir()}${key}.jpg`;
  await FileSystem.writeAsStringAsync(target, dataUri.slice(dataUri.indexOf(',') + 1), {
    encoding: FileSystem.EncodingType.Base64,
  });
  return target;
}

export async function deletePhotos(uris) {
  for (const uri of uris || []) {
    try {
      if (uri?.startsWith(WEB_SCHEME)) {
        await idb('readwrite', (store) => store.delete(uri.slice(WEB_SCHEME.length)));
      } else if (isStoredPhoto(uri)) {
        await FileSystem.deleteAsync(uri, { idempotent: true });
      }
    } catch {
      // Already gone.
    }
  }
}

export async function deleteAllPhotos() {
  try {
    if (Platform.OS === 'web') await idb('readwrite', (store) => store.clear());
    else await FileSystem.deleteAsync(scanDir(), { idempotent: true });
  } catch {
    // Nothing stored.
  }
}
