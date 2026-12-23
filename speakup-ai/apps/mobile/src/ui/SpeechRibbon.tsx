import { LONG_PAUSE_MS, type SpeechMetricsResult } from '@speakup/shared';
import { View } from 'react-native';
import { T } from './index';
import { useColors } from './theme';

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** One answer drawn to scale: solid where there was voice, open where there was not. Long pauses carry their length. */
export function SpeechRibbon({ metrics: m }: { metrics: SpeechMetricsResult }) {
  const c = useColors();
  if (m.timingSource === 'NONE' || m.speakingMs < 1000) return null;
  const pieces: { voice: boolean; ms: number; long?: boolean }[] = [];
  let at = m.voiceStartMs;
  for (const p of m.pauses) {
    pieces.push({ voice: true, ms: Math.max(1, p.startMs - at) }, { voice: false, ms: p.durationMs, long: p.isLong });
    at = p.startMs + p.durationMs;
  }
  pieces.push({ voice: true, ms: Math.max(1, m.voiceStartMs + m.speakingMs - at) });
  const long = m.pauses.filter((p) => p.isLong);
  const summary = long.length ? `${long.length} ${long.length === 1 ? 'pause' : 'pauses'} over ${seconds(LONG_PAUSE_MS)}. The longest was ${seconds(m.longestPauseMs)}.` : 'No long pauses.';

  return (
    <View accessible accessibilityLabel={`You spoke for ${seconds(m.speakingMs)}. ${summary}`} style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: 22, gap: 2 }}>
        {pieces.map((p, i) =>
          p.voice ? (
            <View key={i} style={{ flex: p.ms, minWidth: 3, height: 12, borderRadius: 4, backgroundColor: c.series }} />
          ) : (
            <View key={i} style={{ flex: p.ms, minWidth: p.long ? 34 : 3, height: 22, alignItems: 'center', justifyContent: 'center' }}>
              {p.long ? <T v="label" tone="warm" numberOfLines={1} style={{ fontSize: 12, lineHeight: 16 }}>{seconds(p.ms)}</T> : null}
            </View>
          ),
        )}
      </View>
    </View>
  );
}
