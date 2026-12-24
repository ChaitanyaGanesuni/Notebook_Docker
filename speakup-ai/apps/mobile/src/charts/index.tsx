import type { DayPointDto } from '@speakup/shared';
import { useState } from 'react';
import { Pressable, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { Card, T } from '@/ui';
import { useReveal } from '@/ui/motion';
import { useColors } from '@/ui/theme';

const HEIGHT = 168;
const PAD = { top: 10, bottom: 22, left: 34, right: 10 };

export const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export function niceMax(max: number): number {
  if (max <= 0) return 1;
  const unit = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 2.5, 5, 10].map((m) => m * unit).find((v) => v >= max)!;
}

/** Consecutive days with data share a solid line. Across a missed day only faint dashes run, because nothing is known about that day. */
export function lineSegments(points: ({ x: number; y: number } | null)[]): { x: number; y: number }[][] {
  const out: { x: number; y: number }[][] = [];
  let run: { x: number; y: number }[] = [];
  for (const p of [...points, null]) {
    if (p) run.push(p);
    else if (run.length) {
      out.push(run);
      run = [];
    }
  }
  return out;
}

type Point = { x: number; y: number };
/** The spaces between runs, from the last known point to the next one. */
export const gapsBetween = (runs: Point[][]): [Point, Point][] => runs.slice(1).map((r, i) => [runs[i]!.at(-1)!, r[0]!]);

export interface TrendProps {
  title: string;
  series: DayPointDto[];
  value: (d: DayPointDto) => number | null;
  format: (v: number) => string;
  /** How axis labels read; shorter than the full format. */
  tick?: (v: number) => string;
  kind?: 'line' | 'bar';
  /** Fixed top of the scale, e.g. 100 for scores. */
  max?: number;
  /** A comfortable range drawn behind the line. */
  band?: { from: number; to: number; label: string };
  goal?: { value: number; label: string };
  note?: string;
}

/** One measure over time. Touch or hover to read a day; the latest value is always written out. */
export function Trend({ title, series, value, format, tick = format, kind = 'line', max, band, goal, note }: TrendProps) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const values = series.map(value);
  const known = values.filter((v): v is number => v !== null && (kind === 'line' || v > 0));
  const last = values.reduce<number | null>((at, v, i) => (v !== null && (kind === 'line' || v > 0) ? i : at), null);
  const top = max ?? niceMax(Math.max(...known, band?.to ?? 0, goal?.value ?? 0, 0));
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const step = kind === 'bar' ? plotW / series.length : plotW / Math.max(1, series.length - 1);
  const x = (i: number) => PAD.left + (kind === 'bar' ? step * (i + 0.5) : step * i);
  const y = (v: number) => PAD.top + plotH * (1 - Math.min(1, v / top));
  const shown = picked ?? last;
  const shownValue = shown === null ? null : values[shown]!;
  const pick = (e: GestureResponderEvent) => {
    const at = e.nativeEvent.locationX - PAD.left;
    setPicked(Math.max(0, Math.min(series.length - 1, kind === 'bar' ? Math.floor(at / step) : Math.round(at / step))));
  };
  // The data comes in from the left once; the axis stands still.
  const reveal = useReveal(1300, 250);
  const curtain = useAnimatedStyle(() => ({ width: PAD.left + (width - PAD.left) * reveal.get() }), [width]);
  const ticks = [0, top / 2, top];
  const every = Math.ceil(series.length / (width > 480 ? 7 : 4));
  const bar = Math.min(24, Math.max(3, step - 4));

  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="heading">{title}</T>
          {note ? <T v="small" tone="inkFaint">{note}</T> : null}
        </View>
        {shown !== null ? (
          <View style={{ alignItems: 'flex-end' }} accessibilityLiveRegion="polite">
            <T v="title">{shownValue === null ? 'No practice' : format(shownValue)}</T>
            <T v="label" tone="inkFaint">{shortDate(series[shown]!.date)}</T>
          </View>
        ) : null}
      </View>
      {known.length === 0 ? (
        <View style={{ paddingVertical: 28 }}><T v="small" tone="inkSoft">Nothing here yet. This fills in after your first practice in this period.</T></View>
      ) : (
        <Pressable onPressIn={pick} onHoverOut={() => setPicked(null)} {...({ onMouseMove: (e: { nativeEvent: { offsetX: number } }) => pick({ nativeEvent: { locationX: e.nativeEvent.offsetX } } as GestureResponderEvent) } as object)}
          accessibilityRole="image" accessibilityLabel={`${title}. ${series.map((d, i) => [d, values[i]] as const).filter(([, v]) => v !== null && (kind === 'line' || v! > 0)).map(([d, v]) => `${shortDate(d.date)}: ${format(v!)}`).join('. ')}`}
          onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={{ height: HEIGHT }}>
          {width > 0 ? (
            <View pointerEvents="none">
              <Svg width={width} height={HEIGHT}>
                {band ? <Rect x={PAD.left} y={y(band.to)} width={plotW} height={y(band.from) - y(band.to)} fill={c.band} /> : null}
                {ticks.map((t) => <Line key={t} x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={c.grid} strokeWidth={1} />)}
                {goal ? <Line x1={PAD.left} x2={width - PAD.right} y1={y(goal.value)} y2={y(goal.value)} stroke={c.inkFaint} strokeWidth={1.5} strokeDasharray="4 4" /> : null}
                {shown !== null && picked !== null ? <Line x1={x(shown)} x2={x(shown)} y1={PAD.top} y2={PAD.top + plotH} stroke={c.inkFaint} strokeWidth={1} /> : null}
              </Svg>
              <Animated.View style={[{ position: 'absolute', top: 0, left: 0, height: HEIGHT, overflow: 'hidden' }, curtain]}><Svg width={width} height={HEIGHT}>
                {kind === 'line' ? gapsBetween(lineSegments(values.map((v, i) => (v === null ? null : { x: x(i), y: y(v) })))).map(([p, q]) => <Line key={p.x} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={c.series} strokeWidth={1.5} strokeDasharray="2 6" strokeLinecap="round" opacity={0.55} />) : null}
                {kind === 'bar'
                  ? values.map((v, i) => {
                      if (!v) return null;
                      const h = Math.max(3, PAD.top + plotH - y(v));
                      const r = Math.min(4, bar / 2, h);
                      const left = x(i) - bar / 2;
                      const base = PAD.top + plotH;
                      return <Path key={i} d={`M${left} ${base} v${-(h - r)} q0 ${-r} ${r} ${-r} h${bar - 2 * r} q${r} 0 ${r} ${r} v${h - r} z`} fill={c.series} opacity={picked === null || picked === i ? 1 : 0.45} />;
                    })
                  : lineSegments(values.map((v, i) => (v === null ? null : { x: x(i), y: y(v) }))).map((run) => <Path key={run[0]!.x} d={`M${run.map((p) => `${p.x} ${p.y}`).join(' L')}`} stroke={c.series} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />)}
                {kind === 'line' ? values.map((v, i) => (v === null || (series.length > 15 && i !== shown) ? null : <Circle key={i} cx={x(i)} cy={y(v)} r={i === shown ? 5 : 4} fill={c.series} stroke={c.surface} strokeWidth={2} />)) : null}
              </Svg></Animated.View>
              {ticks.map((t) => <T key={t} v="label" tone="inkFaint" style={{ position: 'absolute', left: 0, width: PAD.left - 6, textAlign: 'right', top: y(t) - 8, fontSize: 11, lineHeight: 16 }}>{tick(t)}</T>)}
              {series.map((d, i) => ((series.length - 1 - i) % every === 0 ? <T key={d.date} v="label" tone="inkFaint" numberOfLines={1} style={{ position: 'absolute', top: HEIGHT - 17, left: Math.min(width - 48, Math.max(PAD.left - 12, x(i) - 24)), width: 48, textAlign: 'center', fontSize: 11, lineHeight: 16 }}>{shortDate(d.date)}</T> : null))}
            </View>
          ) : null}
        </Pressable>
      )}
      {known.length && (band || goal) ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {band ? <View style={{ width: 18, height: 12, borderRadius: 3, backgroundColor: c.band }} /> : <View style={{ width: 18, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: c.inkFaint }} />}
          <T v="label" tone="inkFaint">{band?.label ?? goal?.label}</T>
        </View>
      ) : null}
    </Card>
  );
}
