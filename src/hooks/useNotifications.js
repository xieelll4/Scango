import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { notificationService } from '../services/notificationService';

export function useNotifications() {
  const [notifications, setNotifications] = useState(() => notificationService.getNotifications());
  const [unreadCount, setUnreadCount] = useState(() => notificationService.getUnreadCount());
  const [loading, setLoading] = useState(() => notificationService.isLoading());
  const [error, setError] = useState(() => notificationService.getError());

  const sync = useCallback(() => {
    setNotifications(notificationService.getNotifications());
    setUnreadCount(notificationService.getUnreadCount());
    setLoading(notificationService.isLoading());
    setError(notificationService.getError());
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      await notificationService.refresh();
      setError(false);
    } catch {
      setError(true);
    } finally {
      sync();
    }
  }, [sync]);

  const markAllRead = useCallback(() => {
    notificationService.markAllRead();
    sync();
  }, [sync]);

  const markRead = useCallback(
    (id) => {
      notificationService.markRead(id);
      sync();
    },
    [sync]
  );

  useEffect(() => notificationService.subscribe(sync), [sync]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  return { notifications, unreadCount, loading, error, refresh, markAllRead, markRead };
}

export function useUnreadCount() {
  const [unreadCount, setUnreadCount] = useState(() => notificationService.getUnreadCount());

  useEffect(() => {
    const sync = () => setUnreadCount(notificationService.getUnreadCount());
    const unsubscribe = notificationService.subscribe(sync);
    void notificationService.refresh();
    return unsubscribe;
  }, []);

  return unreadCount;
}
