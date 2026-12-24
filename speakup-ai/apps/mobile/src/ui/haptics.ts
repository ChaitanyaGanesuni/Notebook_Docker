import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const quietly = (p: Promise<void>) => void p.catch(() => undefined);
/** Felt, not seen: your turn has come, your answer was taken, something was finished. */
export const feel = {
  tap: () => Platform.OS !== 'web' && quietly(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  turn: () => Platform.OS !== 'web' && quietly(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  done: () => Platform.OS !== 'web' && quietly(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
};
