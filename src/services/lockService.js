import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';

/**
 * Fingerprint lock: the app asks for a fingerprint before it opens.
 *
 * Only fingerprints are used, not face unlock: on Android the prompt is set to
 * "strong" (Class 3) biometrics, which leaves out camera face unlock. If the
 * finger is not recognised, the user can still get in with the phone's own
 * PIN, so nobody is locked out of their records.
 */
const SETTINGS_KEY = '@prescription_reader:security';
const listeners = new Set();
let cached = null;

/** Can this phone unlock the app with a fingerprint? */
async function getCapability() {
  if (Platform.OS === 'web') {
    return { supported: false, reason: 'Fingerprint lock needs the Android or iPhone app.' };
  }
  try {
    const [hasHardware, enrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    const fingerprint = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
    if (!hasHardware || !fingerprint) {
      return { supported: false, reason: 'This phone has no fingerprint sensor.' };
    }
    if (!enrolled) {
      return { supported: false, reason: "Add a fingerprint in your phone's Settings first." };
    }
    return { supported: true, reason: '' };
  } catch {
    return { supported: false, reason: 'Fingerprint lock is not available on this phone.' };
  }
}

/** The lock is on by default whenever the phone has a fingerprint set up. */
async function getSettings() {
  if (cached) return cached;
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    cached = { lockEnabled: true, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    cached = { lockEnabled: true };
  }
  if (Platform.OS === 'web') cached.lockEnabled = false;
  return cached;
}

/**
 * Shows the phone's fingerprint prompt.
 * - 'fingerprint' (default): fingerprint only.
 * - 'pin': fingerprint, or the phone's PIN / pattern / password.
 * @returns {Promise<boolean>} true when unlocked
 */
async function authenticate(promptMessage = 'Unlock Prescription Reader', method = 'fingerprint') {
  const pinAllowed = method === 'pin';
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      promptSubtitle: pinAllowed ? 'Use your fingerprint or your phone PIN' : 'Touch the fingerprint sensor',
      cancelLabel: 'Cancel',
      biometricsSecurityLevel: 'strong', // fingerprint, not camera face unlock
      disableDeviceFallback: !pinAllowed,
      fallbackLabel: pinAllowed ? 'Use PIN' : '',
    });
    return result.success;
  } catch {
    return false;
  }
}

/** Turning the lock on or off needs the fingerprint first. */
async function setLockEnabled(enabled) {
  const capability = await getCapability();
  if (enabled && !capability.supported) throw new Error(capability.reason || 'Fingerprint lock is not available.');
  const ok = await authenticate(
    enabled ? 'Confirm to turn on fingerprint lock' : 'Confirm to turn off fingerprint lock',
    capability.supported ? 'fingerprint' : 'pin'
  );
  if (!ok) return false;
  const next = { ...(await getSettings()), lockEnabled: enabled };
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  cached = next;
  listeners.forEach((listener) => listener(next));
  return true;
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const lockService = { getCapability, getSettings, authenticate, setLockEnabled, subscribe };
export default lockService;
