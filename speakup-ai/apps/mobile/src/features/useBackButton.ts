import { useEffect } from 'react';
import { BackHandler } from 'react-native';

/** Android's back button or gesture asks before a recording is thrown away. */
export function useBackButton(onBack: () => void): void {
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);
}
