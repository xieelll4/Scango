import { sessionService } from './sessionService';

export const profileService = {
  getProfile() {
    return sessionService.getUser();
  },

  async loadProfile() {
    return sessionService.loadUser();
  },

  async saveProfile({ name, role, licenseNo }) {
    const displayName = String(name || '').trim();
    if (!displayName) throw new Error('Display name is required.');
    return sessionService.setUser({
      ...sessionService.getUser(),
      name: displayName,
      role,
      licenseNo,
    });
  },
};

export default profileService;
