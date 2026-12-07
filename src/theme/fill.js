/**
import { FILL } from '../theme/fill';
 * Pins a view over its whole parent. React Native 0.88 no longer exports
 * StyleSheet.absoluteFillObject (it is undefined on iOS and Android, so
 * spreading it silently did nothing), so use this instead.
 */
export const FILL = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 };
