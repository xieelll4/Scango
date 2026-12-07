import { useEffect, useState } from 'react';
import { resolvePhoto } from '../services/photoStore';

const needsResolve = (uri) => typeof uri === 'string' && uri.startsWith('photo://');

/** Returns a displayable URI for a stored photo reference (or the URI as is). */
export function usePhoto(uri) {
  const [resolved, setResolved] = useState({ from: null, value: null });

  useEffect(() => {
    if (!needsResolve(uri)) return undefined;
    let active = true;
    resolvePhoto(uri).then((value) => {
      if (active) setResolved({ from: uri, value });
    });
    return () => {
      active = false;
    };
  }, [uri]);

  if (!needsResolve(uri)) return uri || null;
  return resolved.from === uri ? resolved.value : null;
}
