import * as LocalAuthentication from 'expo-local-authentication';
import { lockService } from '../../src/services/lockService';

jest.mock('expo-local-authentication', () => ({
  authenticateAsync: jest.fn(),
  hasHardwareAsync: jest.fn(),
  isEnrolledAsync: jest.fn(),
  supportedAuthenticationTypesAsync: jest.fn(),
  AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2 },
}));

beforeEach(() => jest.clearAllMocks());

describe('fingerprint lock', () => {
  test('asks for a fingerprint only: strong biometrics (no camera face unlock), no PIN button', async () => {
    LocalAuthentication.authenticateAsync.mockResolvedValueOnce({ success: true });
    await expect(lockService.authenticate('Unlock')).resolves.toBe(true);
    const [options] = LocalAuthentication.authenticateAsync.mock.calls[0];
    expect(options.biometricsSecurityLevel).toBe('strong');
    expect(options.disableDeviceFallback).toBe(true);
  });

  test('"Use phone PIN instead" allows the phone PIN', async () => {
    LocalAuthentication.authenticateAsync.mockResolvedValueOnce({ success: true });
    await lockService.authenticate('Unlock', 'pin');
    expect(LocalAuthentication.authenticateAsync.mock.calls[0][0].disableDeviceFallback).toBe(false);
  });

  test('a cancelled or failed prompt stays locked', async () => {
    LocalAuthentication.authenticateAsync.mockResolvedValueOnce({ success: false, error: 'user_cancel' });
    await expect(lockService.authenticate('Unlock')).resolves.toBe(false);
    LocalAuthentication.authenticateAsync.mockRejectedValueOnce(new Error('boom'));
    await expect(lockService.authenticate('Unlock')).resolves.toBe(false);
  });

  test.each([
    [{ hardware: true, enrolled: true, types: [1] }, true, ''],
    [{ hardware: true, enrolled: true, types: [2] }, false, 'no fingerprint sensor'],
    [{ hardware: false, enrolled: false, types: [] }, false, 'no fingerprint sensor'],
    [{ hardware: true, enrolled: false, types: [1] }, false, 'Add a fingerprint'],
  ])('capability %o', async ({ hardware, enrolled, types }, supported, reason) => {
    LocalAuthentication.hasHardwareAsync.mockResolvedValueOnce(hardware);
    LocalAuthentication.isEnrolledAsync.mockResolvedValueOnce(enrolled);
    LocalAuthentication.supportedAuthenticationTypesAsync.mockResolvedValueOnce(types);
    const capability = await lockService.getCapability();
    expect(capability.supported).toBe(supported);
    if (reason) expect(capability.reason).toContain(reason);
  });
});
