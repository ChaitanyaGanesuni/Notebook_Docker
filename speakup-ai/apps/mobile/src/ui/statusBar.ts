import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback } from 'react';
import { useColors } from './theme';

/** Matches the clock and battery icons to what is behind them while this screen is in front. */
export function useStatusBar(over: 'dark' | 'bright') {
  const { scheme } = useColors();
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(over === 'dark' ? 'light' : 'dark');
      return () => setStatusBarStyle(scheme === 'dark' ? 'light' : 'dark');
    }, [over, scheme]),
  );
}
