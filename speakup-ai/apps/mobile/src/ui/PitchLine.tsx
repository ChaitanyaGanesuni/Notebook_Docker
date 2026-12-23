import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { T } from './index';
import { useColors } from './theme';

const HEIGHT = 64;
/** The melody of one phrase. Gaps are places without a voice tone, such as "s" and "t". */
export function PitchLine({ contour }: { contour: (number | null)[] }) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const known = contour.filter((v): v is number => v !== null);
  if (known.length < 4) return null;
  const min = Math.min(...known);
  const span = Math.max(4, Math.max(...known) - min);
  let pen = false;
  const d = contour
    .map((v, i) => {
      if (v === null) {
        pen = false;
        return '';
      }
      const p = `${pen ? 'L' : 'M'}${((i / (contour.length - 1)) * (width - 8) + 4).toFixed(1)} ${(HEIGHT - 8 - ((v - min) / span) * (HEIGHT - 16)).toFixed(1)}`;
      pen = true;
      return p;
    })
    .join(' ');
  return (
    <View style={{ gap: 4 }}>
      <T v="label" tone="inkSoft">The melody of your voice, start to end</T>
      <View aria-hidden onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: HEIGHT, borderRadius: 12, backgroundColor: c.sunken }}>
        {width > 0 ? <Svg width={width} height={HEIGHT}><Path d={d} stroke={c.series} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg> : null}
      </View>
    </View>
  );
}
