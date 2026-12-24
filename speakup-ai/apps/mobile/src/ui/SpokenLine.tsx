import { useEffect, useMemo, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { font } from './theme';

/** Longer words and commas take longer to say. */
const weight = (w: string) => w.length + (/[,;:]$/.test(w) ? 4 : /[.!?]$/.test(w) ? 3 : 1.5);

/** How many words of a line have been said so far, following the sentence that is sounding now. */
export function useWordsHeard(voiced: { before: number; words: string[]; ms: number } | null): number {
  // The count belongs to one sentence. Without that, a new line would flash up lit by the count of the line before.
  const [said, setSaid] = useState<{ of: typeof voiced; count: number }>({ of: null, count: 0 });
  useEffect(() => {
    if (!voiced) return;
    const total = voiced.words.reduce((s, w) => s + weight(w), 0);
    let sum = 0;
    // The first word lights up at once, so the text never trails the voice.
    const timers = voiced.words.map((w, i) => {
      const at = (sum / total) * voiced.ms;
      sum += weight(w);
      return setTimeout(() => setSaid({ of: voiced, count: voiced.before + i + 1 }), at);
    });
    return () => timers.forEach(clearTimeout);
  }, [voiced]);
  if (!voiced) return Infinity;
  return said.of === voiced ? said.count : voiced.before;
}

function Word({ text, lit, still }: { text: string; lit: boolean; still: boolean }) {
  const on = useSharedValue(lit ? 1 : 0);
  useEffect(() => {
    on.set(still ? (lit ? 1 : 0) : withTiming(lit ? 1 : 0, { duration: 260 }));
  }, [lit, on, still]);
  const style = useAnimatedStyle(() => ({ opacity: 0.3 + 0.7 * on.get() }));
  return <Animated.Text style={style}>{text}</Animated.Text>;
}

/** The partner's line in large type. Words light up as they are said; screen readers get the whole line. */
export function SpokenLine({ text, heard = Infinity, color = '#fff', size = 30, style }: { text: string; heard?: number; color?: string; size?: number; style?: StyleProp<TextStyle> }) {
  const still = useReducedMotion();
  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text]);
  // Long lines step down so they still fit above the horizon.
  const fontSize = words.length > 45 ? size * 0.68 : words.length > 26 ? size * 0.8 : size;
  const look: TextStyle = { fontFamily: font.heading, fontSize, lineHeight: fontSize * 1.2, letterSpacing: -0.4, color };
  if (heard === Infinity) return <Text style={[look, style]}>{text}</Text>;
  return <Text accessibilityLabel={text} style={[look, style]}>{words.map((w, i) => <Word key={i} text={i ? ` ${w}` : w} lit={i < heard} still={still} />)}</Text>;
}
