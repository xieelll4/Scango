import { useEffect, useState } from 'react';
import { sessionService } from '../services/sessionService';

export function greetingForHour(hour) {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function useGreeting() {
  const [user, setUser] = useState(() => sessionService.getUser());

  useEffect(() => {
    let active = true;
    sessionService.loadUser().then((loaded) => {
      if (active) setUser(loaded);
    });
    const unsubscribe = sessionService.subscribeUser((nextUser) => {
      if (active) setUser(nextUser);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return {
    name: user.name,
    role: user.role,
    greeting: `${greetingForHour(new Date().getHours())}, ${user.name}`,
  };
}
