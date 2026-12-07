import { useCallback, useEffect, useState } from 'react';
import { profileService } from '../services/profileService';
import { sessionService } from '../services/sessionService';

export function useProfile() {
  const [profile, setProfile] = useState(() => profileService.getProfile());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => sessionService.subscribeUser(setProfile), []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const loaded = await profileService.loadProfile();
      setProfile(loaded);
      return loaded;
    } catch {
      setError(true);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const saveProfile = useCallback(async (values) => {
    const saved = await profileService.saveProfile(values);
    setProfile(saved);
    return saved;
  }, []);

  return { profile, loading, error, refresh, saveProfile };
}
