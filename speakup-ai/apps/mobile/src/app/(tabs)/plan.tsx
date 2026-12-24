import { CURRICULUM, WEEKS, type PlanDayDto } from '@speakup/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { api } from '@/lib/api';
import { usePlan, useRefreshAll } from '@/lib/queries';
import { css, inkOnSky, skyAt } from '@/sky/light';
import { Button, Failed, Icon, Loading, Screen, T, useAsk } from '@/ui';
import { Pop, Press } from '@/ui/motion';
import { font, ON_SUN, OnSky, useColors, YOU } from '@/ui/theme';

/** Week by week from night to morning. In the dark theme the morning stays early. */
const LIGHT = { light: [0.04, 0.3, 0.5, 0.86], dark: [0.0, 0.08, 0.16, 0.24] } as const;
const STEP = 92;
const NODE = 58;
/** Where each day sits across the path, as a share of the width: a slow swing from side to side. */
const swing = (day: number) => 0.5 + 0.32 * Math.sin(day * 0.95);

export default function Plan() {
  const router = useRouter();
  const q = usePlan();
  const refresh = useRefreshAll();
  const ask = useAsk();
  const c = useColors();
  if (q.isPending) return <Screen title="Your 30 days"><Loading /></Screen>;
  if (!q.data) return <Screen title="Your 30 days"><Failed error={q.error} retry={() => void q.refetch()} /></Screen>;
  const { days, currentDay, finished } = q.data;
  const done = days.filter((d) => d.status === 'COMPLETED').length;
  const today = days.find((d) => d.day === currentDay);
  const restart = async () => {
    const yes = await ask({ title: 'Start again from day 1?', body: 'Your history, scores and words stay. The new plan starts from your current level.', actions: [{ label: 'Start again', kind: 'primary', value: 'yes' }, { label: 'Cancel', kind: 'quiet', value: 'no' }] });
    if (yes === 'yes') {
      await api.json('POST', '/plan/restart').catch(() => undefined);
      await refresh();
    }
  };
  return (
    <Screen title="Your 30 days" subtitle={finished ? 'All 30 days are done. You can repeat any of them.' : `${done} of ${days.length} days complete. Each day adapts to how the last ones went.`} onRefresh={() => void q.refetch()} refreshing={q.isRefetching}>
      {finished || !today ? null : (
        <View style={{ gap: 14 }}>
          <View style={{ gap: 4 }}><T v="label" tone="inkSoft">{`Today, day ${currentDay}`}</T><T v="title">{today.title}</T><T tone="inkSoft">{CURRICULUM[currentDay - 1]?.coaching}</T></View>
          <Button label={`Continue day ${currentDay}`} icon="microphone" onPress={() => router.push(`/lesson/${currentDay}`)} />
        </View>
      )}
      <View style={{ gap: 12 }}>
        {WEEKS.map((w, i) => <Week key={w.week} title={`Week ${w.week}: ${w.title}`} focus={w.focus} light={LIGHT[c.scheme][i]!} days={days.filter((d) => d.week === w.week)} currentDay={finished ? null : currentDay} />)}
      </View>
      <Button kind="quiet" icon="arrow-counter-clockwise" label="Start again from day 1" onPress={() => void restart()} />
    </Screen>
  );
}

function Week({ title, focus, light, days, currentDay }: { title: string; focus: string; light: number; days: PlanDayDto[]; currentDay: number | null }) {
  const [width, setWidth] = useState(0);
  const s = skyAt(light);
  // Late in the plan the band is bright, so its ink turns dark.
  const bright = inkOnSky(light) === 'ink';
  const at = days.map((d, i) => ({ x: swing(d.day) * width, y: STEP * i + NODE / 2 }));
  const trail = (points: { x: number; y: number }[]) => points.map((p, i) => (i ? `C${points[i - 1]!.x} ${points[i - 1]!.y + STEP / 2} ${p.x} ${p.y - STEP / 2} ${p.x} ${p.y}` : `M${p.x} ${p.y}`)).join('');
  const walked = days.filter((d) => d.status === 'COMPLETED').length + (days.some((d) => d.day === currentDay) ? 1 : 0);
  return (
    <OnSky bright={bright}>
      <View style={{ borderRadius: 32, overflow: 'hidden', padding: 22, gap: 20 }}>
        <LinearGradient colors={[css(s.top), css(s.mid)]} style={{ position: 'absolute', inset: 0 }} />
        <View style={{ gap: 3 }}><T v="heading">{title}</T><T v="small" tone="inkSoft">{focus}</T></View>
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: STEP * days.length - (STEP - NODE) + 4 }}>
          {width ? (
            <>
              <Svg width={width} height={STEP * days.length} style={{ position: 'absolute' }}>
                <Path d={trail(at)} stroke={bright ? 'rgba(6,35,45,0.2)' : 'rgba(255,255,255,0.24)'} strokeWidth={4} strokeLinecap="round" strokeDasharray="1 11" fill="none" />
                {walked > 1 ? <Path d={trail(at.slice(0, walked))} stroke={YOU[1]} strokeWidth={5} strokeLinecap="round" fill="none" /> : null}
              </Svg>
              {days.map((d, i) => <Day key={d.day} d={d} x={at[i]!.x} y={at[i]!.y} width={width} current={d.day === currentDay} bright={bright} index={i} />)}
            </>
          ) : null}
        </View>
      </View>
    </OnSky>
  );
}

function Pulse() {
  const still = useReducedMotion();
  const at = useSharedValue(0);
  useEffect(() => {
    if (!still) at.set(withRepeat(withTiming(1, { duration: 2200, easing: Easing.out(Easing.quad) }), -1));
  }, [at, still]);
  const style = useAnimatedStyle(() => ({ opacity: 0.55 * (1 - at.get()), transform: [{ scale: 1 + at.get() * 0.7 }] }));
  return <Animated.View style={[{ position: 'absolute', width: NODE, height: NODE, borderRadius: NODE / 2, backgroundColor: YOU[1] }, style]} />;
}

function Day({ d, x, y, width, current, bright, index }: { d: PlanDayDto; x: number; y: number; width: number; current: boolean; bright: boolean; index: number }) {
  const router = useRouter();
  const locked = d.status === 'LOCKED';
  const complete = d.status === 'COMPLETED';
  const right = x < width / 2;
  const label = <View style={{ flex: 1, justifyContent: 'center' }}><T v="strong" tone={locked ? 'inkSoft' : 'ink'} style={[{ textAlign: right ? 'left' : 'right', fontSize: 15, lineHeight: 19 }, current && { fontFamily: font.display, fontSize: 18, lineHeight: 22 }]}>{d.title}</T>{complete && d.score !== null ? <T v="label" tone="inkSoft" style={{ textAlign: right ? 'left' : 'right' }}>{`Score ${d.score}`}</T> : null}</View>;
  return (
    <Press accessibilityRole="button" disabled={locked} accessibilityState={{ disabled: locked }} onPress={() => router.push(`/lesson/${d.day}`)}
      accessibilityLabel={`Day ${d.day}, ${d.title}. ${complete ? `Complete${d.score !== null ? `, score ${d.score}` : ''}` : locked ? 'Opens after the day before it' : 'Open'}`}
      style={{ position: 'absolute', top: y - NODE / 2, ...(right ? { left: x - NODE / 2, right: 0 } : { left: 0, right: width - x - NODE / 2 }) }} inner={{ height: NODE, flexDirection: right ? 'row' : 'row-reverse', gap: 14, alignItems: 'center' }}>
      <Pop delay={120 + index * 50}>
        {current ? <Pulse /> : null}
        <View style={{ width: NODE, height: NODE, borderRadius: NODE / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: bright ? 'rgba(255,255,255,0.72)' : locked ? 'rgba(255,255,255,0.13)' : '#1B4350' }}>
          {complete || current ? <LinearGradient colors={[YOU[1], current ? YOU[0] : '#FF9A5A']} style={{ position: 'absolute', inset: 0 }} /> : null}
          {complete ? <Icon name="check" size={24} color={ON_SUN} /> : locked ? <T v="heading" tone="inkSoft">{d.day}</T> : <T v="title" style={current ? { color: ON_SUN } : undefined}>{d.day}</T>}
        </View>
      </Pop>
      {label}
    </Press>
  );
}
