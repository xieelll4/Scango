import * as LocalAuthentication from 'expo-local-authentication';
import { lockService } from '../../src/services/lockService';

jest.mock('expo-local-authentication', () => ({
  authenticateAsync: jest.fn(),
  hasHardwareAsync: jest.fn(),
  isEnrolledAsync: jest.fn(),
  supportedAuthenticationTypesAsync: jest.fn(),
  getEnrolledLevelAsync: jest.fn(),
  AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2 },
  SecurityLevel: { NONE: 0 },
}));

describe('lockService.authenticate', () => {
  it('falls back to the phone passcode when Face ID is refused (Expo Go)', async () => {
    LocalAuthentication.authenticateAsync
      .mockResolvedValueOnce({ success: false, error: 'missing_usage_description' })
      .mockResolvedValueOnce({ success: true });

    await expect(lockService.authenticate('Unlock', 'biometric')).resolves.toBe(true);

    const [first, second] = LocalAuthentication.authenticateAsync.mock.calls.map(([options]) => options);
    expect(first.disableDeviceFallback).toBe(true);
    expect(second.disableDeviceFallback).toBe(false);
    expect(lockService.isFaceIdBlocked()).toBe(true);
  });

  it('does not retry when the user cancels', async () => {
    LocalAuthentication.authenticateAsync.mockReset();
    LocalAuthentication.authenticateAsync.mockResolvedValueOnce({ success: false, error: 'user_cancel' });
    await expect(lockService.authenticate('Unlock', 'any')).resolves.toBe(false);
    expect(LocalAuthentication.authenticateAsync).toHaveBeenCalledTimes(1);
  });
});
