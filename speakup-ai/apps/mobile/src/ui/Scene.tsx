import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path, Polygon, Rect } from 'react-native-svg';
import { radius } from './theme';

const SKY = '#CFE6F5';
/** A small standing figure; pose is chosen by the arm and leg paths. */
function Person({ x, y, top, legs = '#33475B', skin = '#B97A56', hair = '#2A1E17', arm = 'M-8 -34 L-14 -16 M8 -34 L14 -16', leg = 'M-4 -10 L-6 14 M4 -10 L6 14', s = 1 }: { x: number; y: number; top: string; legs?: string; skin?: string; hair?: string; arm?: string; leg?: string; s?: number }) {
  return (
    <G x={x} y={y} scale={s}>
      <Path d={leg} stroke={legs} strokeWidth={6} strokeLinecap="round" fill="none" />
      <Path d={arm} stroke={top} strokeWidth={5} strokeLinecap="round" fill="none" />
      <Rect x={-9} y={-40} width={18} height={32} rx={8} fill={top} />
      <Circle cx={0} cy={-50} r={9} fill={skin} />
      <Path d="M-9 -52 A9 9 0 0 1 9 -52 Q4 -57 -9 -52" fill={hair} />
    </G>
  );
}
const Tree = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <G x={x} y={y} scale={s}><Rect x={-5} y={-40} width={10} height={42} fill="#7A5236" /><Circle cx={0} cy={-62} r={30} fill="#4E9A63" /><Circle cx={-20} cy={-48} r={20} fill="#5CAB71" /><Circle cx={20} cy={-48} r={20} fill="#438A57" /></G>
);

function Park() {
  return (
    <>
      <Rect width={400} height={250} fill={SKY} />
      <Circle cx={345} cy={42} r={22} fill="#FFD36B" />
      <Path d="M40 46 q14 -16 28 0 q16 -6 18 8 h-58 q-2 -10 12 -8" fill="#fff" />
      <Path d="M0 150 Q110 118 210 146 T400 138 V250 H0 Z" fill="#A9D8A0" />
      <Path d="M250 250 Q230 200 285 168 Q305 156 300 144" stroke="#EAD9B5" strokeWidth={26} fill="none" />
      <Ellipse cx={92} cy={206} rx={78} ry={24} fill="#7DB9DC" />
      <Path d="M70 200 q8 -12 20 -4 l8 -10 q10 -2 8 6 l-6 2 q0 14 -16 12 q-12 0 -14 -6" fill="#fff" />
      <Path d="M118 214 q6 -8 14 -3 l6 -7 q7 -1 5 5 l-4 1 q0 10 -11 9 q-9 0 -10 -5" fill="#F4C64E" />
      <Tree x={36} y={150} /><Tree x={372} y={158} s={1.15} />
      <G><Rect x={176} y={168} width={66} height={6} fill="#8A5A3B" /><Rect x={176} y={152} width={66} height={5} fill="#8A5A3B" /><Path d="M182 174 v14 M236 174 v14" stroke="#4B3425" strokeWidth={4} /></G>
      <Person x={208} y={176} top="#8E5BB5" hair="#C9C9C9" arm="M-6 -32 L-2 -18 L6 -22 M6 -32 L2 -18" leg="M-4 -10 L-4 0 L-4 14 M4 -10 L4 14" s={0.9} />
      <Rect x={199} y={152} width={18} height={12} fill="#fff" stroke="#999" />
      <Person x={290} y={206} top="#E4572E" arm="M-8 -34 L-18 -24 M8 -34 L18 -40" leg="M-3 -10 L-14 10 M3 -10 L14 8" />
      <G x={336} y={216}><Ellipse cx={0} cy={-6} rx={15} ry={7} fill="#9A6A43" /><Circle cx={15} cy={-13} r={6} fill="#9A6A43" /><Path d="M-10 -2 v10 M10 -2 v10 M-15 -8 l-8 -8" stroke="#9A6A43" strokeWidth={3.5} strokeLinecap="round" /></G>
      <Line x1={308} y1={166} x2={344} y2={204} stroke="#333" strokeWidth={1.4} />
      <Person x={150} y={232} top="#2F80C3" arm="M-8 -34 L-20 -50 M8 -34 L14 -18" s={0.75} />
      <Line x1={135} y1={194} x2={150} y2={96} stroke="#666" strokeWidth={1} /><Polygon points="150,96 134,76 150,54 166,76" fill="#EF476F" /><Path d="M134 76 H166 M150 54 V96" stroke="#fff" strokeWidth={1.4} />
    </>
  );
}
function Office() {
  return (
    <>
      <Rect width={400} height={250} fill="#EFF2F5" /><Rect y={196} width={400} height={54} fill="#C9B79C" />
      <Rect x={22} y={24} width={104} height={82} fill={SKY} stroke="#8FA1AE" strokeWidth={4} /><Path d="M36 106 V74 h18 v32 M62 106 V56 h20 v50 M90 106 V82 h20 v24" fill="#8AA8BD" /><Line x1={74} y1={24} x2={74} y2={106} stroke="#8FA1AE" strokeWidth={3} />
      <Rect x={164} y={26} width={128} height={78} fill="#fff" stroke="#A9B6C0" strokeWidth={4} /><Path d="M178 46 h30 v18 h-30 z M238 46 h34 v18 h-34 z M208 78 h34 v16 h-34 z M208 55 h30 M255 64 v22 h-13" stroke="#257DE0" strokeWidth={2.5} fill="none" />
      <Circle cx={342} cy={50} r={20} fill="#fff" stroke="#33475B" strokeWidth={4} /><Path d="M342 50 V37 M342 50 l9 6" stroke="#33475B" strokeWidth={3} strokeLinecap="round" />
      <Person x={306} y={182} top="#176B72" hair="#5A2E16" skin="#E0AC82" arm="M-8 -34 L-26 -52 M8 -34 L14 -16" />
      <Rect x={40} y={158} width={196} height={9} rx={2} fill="#7E5E43" /><Path d="M52 167 v48 M224 167 v48" stroke="#5C4330" strokeWidth={6} />
      <Rect x={74} y={128} width={44} height={28} rx={3} fill="#22333F" /><Path d="M82 138 h20 M82 145 h28" stroke="#6BD39B" strokeWidth={2.5} /><Rect x={92} y={155} width={8} height={4} fill="#22333F" />
      <Rect x={168} y={128} width={44} height={28} rx={3} fill="#22333F" /><Rect x={186} y={155} width={8} height={4} fill="#22333F" /><Path d="M176 148 l8 -8 l8 5 l12 -11" stroke="#FFB25E" strokeWidth={2.5} fill="none" />
      <Rect x={134} y={145} width={12} height={13} rx={2} fill="#EF476F" /><Path d="M137 141 q3 -5 0 -9 M143 141 q3 -5 0 -9" stroke="#9AA8B2" strokeWidth={1.6} fill="none" />
      <Person x={94} y={226} top="#E4572E" arm="M-8 -34 L-12 -52 M8 -34 L12 -52" leg="M-4 -10 L-6 8 M4 -10 L6 8" /><Path d="M80 214 h28 M94 214 v24" stroke="#33475B" strokeWidth={5} />
      <Person x={190} y={226} top="#6A4CE2" hair="#111" arm="M-8 -34 L-14 -20 M8 -34 L10 -56" leg="M-4 -10 L-6 8 M4 -10 L6 8" /><Path d="M176 214 h28 M190 214 v24" stroke="#33475B" strokeWidth={5} />
      <G x={366} y={214}><Path d="M-12 0 h24 l-4 22 h-16 z" fill="#C2693F" /><Path d="M0 0 Q-24 -20 -14 -46 M0 0 Q2 -34 6 -58 M0 0 Q22 -18 20 -40" stroke="#438A57" strokeWidth={7} fill="none" strokeLinecap="round" /></G>
    </>
  );
}
function Station() {
  return (
    <>
      <Rect width={400} height={250} fill="#DDE6EC" /><Path d="M0 0 H400 V30 L200 14 L0 30 Z" fill="#5B6F7E" /><Path d="M60 26 V150 M340 26 V150" stroke="#7F919E" strokeWidth={8} />
      <Rect x={0} y={62} width={286} height={88} rx={12} fill="#257DE0" /><Path d="M286 62 q32 6 38 60 q2 28 -14 28 h-24 z" fill="#1B5FAE" /><Rect y={118} width={312} height={7} fill="#FFD36B" />
      {[16, 74, 190].map((x) => <Rect key={x} x={x} y={76} width={44} height={30} rx={4} fill={SKY} />)}
      <Rect x={132} y={74} width={44} height={76} rx={3} fill="#DCEBFA" /><Line x1={154} y1={74} x2={154} y2={150} stroke="#1B5FAE" strokeWidth={2} />
      <Circle cx={38} cy={92} r={8} fill="#B97A56" /><Path d="M28 106 q10 -12 20 0" fill="#E4572E" /><Circle cx={214} cy={92} r={8} fill="#E0AC82" /><Path d="M204 106 q10 -12 20 0" fill="#176B72" />
      <Rect y={150} width={400} height={100} fill="#B9B4AC" /><Rect y={150} width={400} height={7} fill="#F2C94C" />
      <Rect x={226} y={20} width={96} height={30} rx={4} fill="#10202B" /><Path d="M236 30 h40 M236 40 h28 M292 30 h20 M292 40 h20" stroke="#FFB25E" strokeWidth={3} />
      <Person x={150} y={196} top="#EF476F" hair="#6B3B1C" arm="M-8 -34 L-24 -44 M8 -34 L14 -16" leg="M-3 -10 L-12 10 M3 -10 L12 10" /><Rect x={164} y={180} width={22} height={28} rx={4} fill="#2F855A" /><Path d="M168 180 v-10 h14 v10" stroke="#22543D" strokeWidth={3} fill="none" />
      <Person x={262} y={212} top="#33475B" arm="M-8 -34 L-14 -16 M8 -34 L4 -48" /><Rect x={260} y={158} width={7} height={11} rx={2} fill="#111" />
      <Person x={60} y={216} top="#8E5BB5" hair="#222" arm="M-8 -34 L-14 -16 M8 -34 L20 -18" /><Person x={86} y={226} top="#F2A600" s={0.65} arm="M-8 -34 L-10 -36 M8 -34 L14 -20" />
      <G><Rect x={318} y={196} width={62} height={6} fill="#8A5A3B" /><Path d="M324 202 v18 M374 202 v18" stroke="#4B3425" strokeWidth={4} /></G><Person x={348} y={204} top="#176B41" hair="#ddd" leg="M-4 -10 L-6 16 M4 -10 L6 16" s={0.95} />
      <Circle cx={360} cy={84} r={17} fill="#fff" stroke="#10202B" strokeWidth={4} /><Path d="M360 84 V73 M360 84 h8" stroke="#10202B" strokeWidth={3} strokeLinecap="round" />
    </>
  );
}

const SCENES = { park: [Park, 'A park'], office: [Office, 'An office'], station: [Station, 'A train station'] } as const;
export const sceneOf = (prompt: string): keyof typeof SCENES | null => {
  const key = prompt.startsWith('SCENE:') ? prompt.slice(6) : '';
  return key in SCENES ? (key as keyof typeof SCENES) : null;
};
/** The label stays general on purpose: naming what is in the picture is the exercise. */
export function Scene({ name }: { name: keyof typeof SCENES }) {
  const [Drawing, label] = SCENES[name];
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${label} with several people in it`} style={{ width: '100%', aspectRatio: 1.6, borderRadius: radius.l, overflow: 'hidden' }}>
      <Svg width="100%" height="100%" viewBox="0 0 400 250" preserveAspectRatio="xMidYMid slice"><Drawing /></Svg>
    </View>
  );
}
