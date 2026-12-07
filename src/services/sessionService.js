/**
 * The person using the app on this device. Anyone can use it: it starts as
 * "Guest" and the name can be changed in Settings.
 *
 * The account has a name and an optional sign-off PIN. The PIN is stored only as a salted PBKDF2-SHA256 hash, and the
 * account list itself is kept in encrypted storage on iOS/Android.
 *
 * The rest of the app reads the signed-in account through getUser(), which
 * never includes the PIN hash.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getRandomBytes } from 'expo-crypto';
import { pbkdf2 } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import { readJson, writeJson, bytesToBase64, base64ToBytes } from './secureStorage';

const LEGACY_USER_KEY = '@prescription_reader:user';
const ACCOUNTS_KEY = '@prescription_reader:accounts';
const CURRENT_KEY = '@prescription_reader:current-account';
const PIN_ITERATIONS = 20000;
const MAX_ACCOUNTS = 12;

const PERMISSIONS = {
  pharmacist: ['read', 'confirm', 'delete', 'export'],
  reviewer: ['read', 'confirm', 'delete', 'export'],
  viewer: ['read'],
};

const DEFAULT_ACCOUNT = {
  id: 'acct_default',
  name: 'Guest',
  role: 'pharmacist',
  licenseNo: '',
  pin: null,
};

let accounts = [DEFAULT_ACCOUNT];
let currentId = DEFAULT_ACCOUNT.id;
const userListeners = new Set();

const publicView = (account) => ({
  id: account.id,
  name: account.name,
  role: account.role,
  licenseNo: account.licenseNo || '',
  hasPin: Boolean(account.pin),
});

const current = () => accounts.find((account) => account.id === currentId) || accounts[0];

function emitUser() {
  const user = publicView(current());
  userListeners.forEach((listener) => listener(user));
}

async function persist() {
  await writeJson(ACCOUNTS_KEY, accounts);
  await AsyncStorage.setItem(CURRENT_KEY, currentId);
}

function hashPin(pin, saltBytes) {
  return bytesToBase64(pbkdf2(sha256, String(pin), saltBytes, { c: PIN_ITERATIONS, dkLen: 32 }));
}

function makePin(pin) {
  const value = String(pin || '');
  if (!/^\d{4,8}$/.test(value)) throw new Error('Use a PIN of 4 to 8 digits.');
  const salt = getRandomBytes(16);
  return { salt: bytesToBase64(salt), hash: hashPin(value, salt), iterations: PIN_ITERATIONS };
}

function checkPin(account, pin) {
  if (!account?.pin) return true;
  const computed = hashPin(String(pin || ''), base64ToBytes(account.pin.salt));
  // Compare without stopping at the first difference.
  let diff = computed.length ^ account.pin.hash.length;
  for (let i = 0; i < Math.min(computed.length, account.pin.hash.length); i += 1) {
    diff |= computed.charCodeAt(i) ^ account.pin.hash.charCodeAt(i);
  }
  return diff === 0;
}

const cleanName = (value) => String(value || '').trim().slice(0, 80);
const cleanLicense = (value) => String(value || '').trim().slice(0, 40);

export const sessionService = {
  async loadUser() {
    try {
      const stored = await readJson(ACCOUNTS_KEY);
      if (Array.isArray(stored) && stored.length) {
        // Older versions started everyone as "Dr. Reyes"; nobody chose that name.
        accounts = stored.map((account) =>
          account.id === DEFAULT_ACCOUNT.id && account.name === 'Dr. Reyes' ? { ...account, name: DEFAULT_ACCOUNT.name } : account
        );
      } else {
        // First run on this version: carry over the old single display name.
        const legacy = JSON.parse((await AsyncStorage.getItem(LEGACY_USER_KEY)) || 'null');
        accounts = [{ ...DEFAULT_ACCOUNT, ...(legacy?.name ? { name: legacy.name } : {}) }];
        await writeJson(ACCOUNTS_KEY, accounts);
      }
      const savedId = await AsyncStorage.getItem(CURRENT_KEY);
      currentId = accounts.some((account) => account.id === savedId) ? savedId : accounts[0].id;
    } catch {
      accounts = [DEFAULT_ACCOUNT];
      currentId = DEFAULT_ACCOUNT.id;
    }
    emitUser();
    return publicView(current());
  },

  /** Updates the user's name. */
  async setUser(user) {
    const name = cleanName(user?.name) || current().name;
    accounts = accounts.map((account) =>
      account.id === currentId
        ? {
            ...account,
            name,
            role: PERMISSIONS[user?.role] ? user.role : account.role,
            licenseNo: user?.licenseNo !== undefined ? cleanLicense(user.licenseNo) : account.licenseNo,
          }
        : account
    );
    await persist();
    emitUser();
    return publicView(current());
  },

  getUser() {
    return publicView(current());
  },

  listAccounts() {
    return accounts.map(publicView);
  },

  async addAccount({ name, licenseNo, pin }) {
    const cleanedName = cleanName(name);
    if (!cleanedName) throw new Error('Enter the pharmacist’s name.');
    if (accounts.length >= MAX_ACCOUNTS) throw new Error(`This device can hold ${MAX_ACCOUNTS} pharmacists.`);
    const account = {
      id: `acct_${Date.now().toString(36)}${bytesToBase64(getRandomBytes(3)).replace(/[^a-z0-9]/gi, '')}`,
      name: cleanedName,
      role: 'pharmacist',
      licenseNo: cleanLicense(licenseNo),
      pin: pin ? makePin(pin) : null,
    };
    accounts = [...accounts, account];
    await persist();
    return publicView(account);
  },

  /** Switches pharmacist; asks for that pharmacist's PIN if they set one. */
  async switchAccount(id, pin) {
    const account = accounts.find((item) => item.id === id);
    if (!account) throw new Error('That pharmacist is not on this device.');
    if (!checkPin(account, pin)) throw new Error('Wrong PIN.');
    currentId = id;
    await persist();
    emitUser();
    return publicView(account);
  },

  async removeAccount(id) {
    if (id === currentId) throw new Error('Switch to another pharmacist before removing this one.');
    accounts = accounts.filter((account) => account.id !== id);
    await persist();
  },

  /** Sets, changes or clears (pin = null) the signed-in pharmacist's PIN. */
  async setPin(pin, currentPin) {
    const account = current();
    if (!checkPin(account, currentPin)) throw new Error('The current PIN is wrong.');
    accounts = accounts.map((item) => (item.id === account.id ? { ...item, pin: pin ? makePin(pin) : null } : item));
    await persist();
    emitUser();
  },

  /** True when the PIN matches (or the signed-in pharmacist has no PIN). */
  verifyPin(pin) {
    return checkPin(current(), pin);
  },

  subscribeUser(listener) {
    userListeners.add(listener);
    return () => userListeners.delete(listener);
  },

  can(action) {
    return (PERMISSIONS[current().role] || PERMISSIONS.viewer).includes(action);
  },
};

export default sessionService;
