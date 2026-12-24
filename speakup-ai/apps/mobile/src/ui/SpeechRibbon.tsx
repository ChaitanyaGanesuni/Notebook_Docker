import { LONG_PAUSE_MS, type SpeechMetricsResult } from '@speakup/shared';
import { View } from 'react-native';
import { T } from './index';
import { useColors } from './theme';
import { Voiceprint } from './Voiceprint';

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** One answer from its first to its last word: the shape of the voice, with the length of every long silence written into it. */
export function SpeechRibbon({ metrics: m, animate }: { metrics: SpeechMetricsResult; animate?: boolean }) {
  const c = useColors();
  if (m.timingSource === 'NONE' || m.speakingMs < 1000) return null;
  const long = m.pauses.filter((p) => p.isLong);
  const summary = long.length ? `${long.length} ${long.length === 1 ? 'pause' : 'pauses'} over ${seconds(LONG_PAUSE_MS)}. The longest was ${seconds(m.longestPauseMs)}.` : 'No long pauses.';
  // Sessions from before voiceprints were stored are drawn from their pauses alone, at one height.
  const shape = m.voiceprint?.length ? m.voiceprint : Array.from({ length: 120 }, (_, i) => {
    const at = m.voiceStartMs + ((i + 0.5) / 120) * m.speakingMs;
    return m.pauses.some((p) => at >= p.startMs && at < p.startMs + p.durationMs) ? 0 : 45;
  });
  return (
    <View accessible accessibilityLabel={`You spoke for ${seconds(m.speakingMs)}. ${summary}`}>
      <Voiceprint values={shape} height={56} animate={animate} />
      {long.map((p) => (
        <View key={p.startMs} style={{ position: 'absolute', top: 0, bottom: 0, left: `${((p.startMs - m.voiceStartMs) / m.speakingMs) * 100}%`, width: `${(p.durationMs / m.speakingMs) * 100}%`, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ backgroundColor: c.surface, paddingHorizontal: 5, borderRadius: 8 }}><T v="label" tone="warm" numberOfLines={1} style={{ fontSize: 12.5, lineHeight: 17 }}>{seconds(p.durationMs)}</T></View>
        </View>
      ))}
    </View>
  );
}
