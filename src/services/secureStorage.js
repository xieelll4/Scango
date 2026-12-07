/**
 * JSON storage that is encrypted at rest on iOS and Android.
 *
 * A random 256-bit key is created on first use and kept in the system keychain
 * (iOS) or keystore (Android) through expo-secure-store, readable only on this
 * device. Data is sealed with XChaCha20-Poly1305 before it reaches
 * AsyncStorage, so a copied storage file can't be read or silently changed.
 *
 * Browsers have no equivalent key store, so on web data is stored as plain
 * JSON and `isEncryptionAvailable()` reports false.
 */
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { getRandomBytes } from 'expo-crypto';
import { xchacha20poly1305 } from '@noble/ciphers/chacha';
import { bytesToUtf8, utf8ToBytes } from '@noble/ciphers/utils';

const KEY_NAME = 'prescription_reader_records_key_v1';
const PREFIX = 'enc1:';
const NONCE_BYTES = 24;

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP = new Uint8Array(128);
for (let i = 0; i < ALPHABET.length; i += 1) LOOKUP[ALPHABET.charCodeAt(i)] = i;

export function bytesToBase64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += ALPHABET[a >> 2] + ALPHABET[((a & 3) << 4) | (b >> 4)];
    out += i + 1 < bytes.length ? ALPHABET[((b & 15) << 2) | (c >> 6)] : '=';
    out += i + 2 < bytes.length ? ALPHABET[c & 63] : '=';
  }
  return out;
}

export function base64ToBytes(text) {
  const clean = text.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let index = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = LOOKUP[clean.charCodeAt(i)];
    const b = LOOKUP[clean.charCodeAt(i + 1)];
    const c = LOOKUP[clean.charCodeAt(i + 2)];
    const d = LOOKUP[clean.charCodeAt(i + 3)];
    bytes[index++] = (a << 2) | (b >> 4);
    if (i + 2 < clean.length) bytes[index++] = ((b & 15) << 4) | (c >> 2);
    if (i + 3 < clean.length) bytes[index++] = ((c & 3) << 6) | d;
  }
  return bytes.slice(0, index);
}

let keyPromise = null;

async function loadKey() {
  if (Platform.OS === 'web') return null;
  try {
    if (!(await SecureStore.isAvailableAsync())) return null;
    const stored = await SecureStore.getItemAsync(KEY_NAME);
    if (stored) return base64ToBytes(stored);
    const fresh = getRandomBytes(32);
    await SecureStore.setItemAsync(KEY_NAME, bytesToBase64(fresh), {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    return fresh;
  } catch {
    return null;
  }
}

function getKey() {
  if (!keyPromise) keyPromise = loadKey();
  return keyPromise;
}

export async function isEncryptionAvailable() {
  return Boolean(await getKey());
}

export async function readJson(storageKey) {
  const raw = await AsyncStorage.getItem(storageKey);
  if (!raw) return null;
  const key = await getKey();
  if (!raw.startsWith(PREFIX)) {
    const value = JSON.parse(raw);
    // Data saved before encryption existed: seal it now.
    if (key) await writeJson(storageKey, value);
    return value;
  }
  if (!key) throw new Error('These records are encrypted and the device key is not available.');
  const sealed = base64ToBytes(raw.slice(PREFIX.length));
  const nonce = sealed.slice(0, NONCE_BYTES);
  const plain = xchacha20poly1305(key, nonce).decrypt(sealed.slice(NONCE_BYTES));
  return JSON.parse(bytesToUtf8(plain));
}

export async function writeJson(storageKey, value) {
  const json = JSON.stringify(value);
  const key = await getKey();
  if (!key) {
    await AsyncStorage.setItem(storageKey, json);
    return;
  }
  const nonce = getRandomBytes(NONCE_BYTES);
  const cipher = xchacha20poly1305(key, nonce).encrypt(utf8ToBytes(json));
  const sealed = new Uint8Array(NONCE_BYTES + cipher.length);
  sealed.set(nonce, 0);
  sealed.set(cipher, NONCE_BYTES);
  await AsyncStorage.setItem(storageKey, PREFIX + bytesToBase64(sealed));
}
