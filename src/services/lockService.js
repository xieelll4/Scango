import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';

const SETTINGS_KEY = '@prescription_reader:security';
const listeners = new Set();
let cached = null;
// Set when the app can't use Face ID here (Expo Go has no Face ID permission).
let faceIdBlocked = false;

/** What this device can use to unlock the app. */
async function getCapability() {
  if (Platform.OS === 'web') {
    return { supported: false, enrolled: false, label: 'Device lock', reason: 'App lock needs the iOS or Android app.' };
  }
  try {
    const [hasHardware, enrolled, types, level] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
      LocalAuthentication.getEnrolledLevelAsync(),
    ]);
    const { AuthenticationType, SecurityLevel } = LocalAuthentication;
    const label = !enrolled
      ? 'Passcode'
      : types.includes(AuthenticationType.FACIAL_RECOGNITION)
        ? Platform.OS === 'ios' ? 'Face ID' : 'Face unlock'
        : types.includes(AuthenticationType.FINGERPRINT)
          ? Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint'
          : 'Passcode';
    const hasPasscode = level !== SecurityLevel.NONE;
    return {
      supported: hasPasscode || (hasHardware && enrolled),
      enrolled,
      label,
      reason: hasPasscode ? '' : 'Set a passcode on this device first.',
    };
  } catch {
    return { supported: false, enrolled: false, label: 'Device lock', reason: 'Device lock is not available.' };
  }
}

/** App lock is on by default; it only stays off once the user turns it off. */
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
 * Asks the phone to confirm it is the owner.
 * - 'biometric': Face ID / fingerprint only, with no passcode button.
 * - 'any' (default): biometrics, with the phone passcode as the fallback. When
 *   no biometrics are set up, the phone asks for its passcode straight away.
 */
async function authenticate(promptMessage = 'Unlock Prescription Reader', method = 'any') {
  const biometricOnly = method === 'biometric' && !faceIdBlocked;
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Cancel',
      disableDeviceFallback: biometricOnly,
      fallbackLabel: biometricOnly ? '' : 'Enter Passcode',
    });
    // Expo Go on iPhone can't show Face ID (it lacks the Face ID permission), so
    // iOS refuses straight away. Use the phone passcode instead.
    if (!result.success && biometricOnly && ['missing_usage_description', 'not_available'].includes(result.error)) {
      faceIdBlocked = true;
      return authenticate(promptMessage, 'any');
    }
    return result.success;
  } catch {
    return false;
  }
}

/** Turning the lock on or off asks for the device unlock first. */
async function setLockEnabled(enabled) {
  const capability = await getCapability();
  if (enabled && !capability.supported) throw new Error(capability.reason || 'App lock is not available.');
  const ok = await authenticate(enabled ? 'Confirm to turn on app lock' : 'Confirm to turn off app lock');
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

/** True once Face ID turned out to be unusable in this app (e.g. in Expo Go). */
const isFaceIdBlocked = () => faceIdBlocked;

export const lockService = { getCapability, getSettings, authenticate, setLockEnabled, subscribe, isFaceIdBlocked };
export default lockService;
