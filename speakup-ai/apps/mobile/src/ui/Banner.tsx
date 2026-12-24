import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { css, skyAt } from '@/sky/light';
import { IconButton, T, useGoBack } from '.';
import { Motif, type MotifName } from './Motif';
import { Rise } from './motion';
import { useStatusBar } from './statusBar';
import { CONTENT_WIDTH, OnSky } from './theme';

/** The top of a page that belongs to one way of practising. It wears the same drawing as its tile. */
export function Banner({ motif, title, subtitle, light = 0.12, back, right }: { motif: MotifName; title: string; subtitle?: string; light?: number; back?: boolean; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const goBack = useGoBack();
  useStatusBar('dark');
  const s = skyAt(light);
  return (
    <OnSky>
      <View style={{ alignItems: 'center', paddingTop: insets.top + 12, paddingBottom: 56, backgroundColor: css(s.top) }}>
        <LinearGradient colors={[css(s.top), css(s.mid)]} style={{ position: 'absolute', inset: 0 }} />
        <View style={{ width: '100%', maxWidth: CONTENT_WIDTH + 40, paddingHorizontal: 20, gap: 20 }}>
          {back || right ? <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{back ? <IconButton filled icon="arrow-left" label="Back" onPress={goBack} /> : <View />}{right}</View> : null}
          <Motif name={motif} width={230} height={92} />
          <Rise style={{ gap: 6 }}>
            <T v="hero">{title}</T>
            {subtitle ? <T tone="inkSoft">{subtitle}</T> : null}
          </Rise>
        </View>
      </View>
    </OnSky>
  );
}
