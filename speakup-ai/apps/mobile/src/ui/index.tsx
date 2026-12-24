import { useRouter } from 'expo-router';
import { Children, createContext, Fragment, isValidElement, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, Text, TextInput, View, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName, type Tone } from './Icon';
import { Press, Rise, SOFT, SPRING } from './motion';
import { CONTENT_WIDTH, font, radius, space, useColors, type Colors } from './theme';

export { Icon, type IconName };

const VARIANTS = {
  display: { fontFamily: font.display, fontSize: 40, lineHeight: 43, letterSpacing: -1 },
  hero: { fontFamily: font.display, fontSize: 34, lineHeight: 38, letterSpacing: -0.7 },
  title: { fontFamily: font.display, fontSize: 27, lineHeight: 32, letterSpacing: -0.4 },
  heading: { fontFamily: font.heading, fontSize: 20, lineHeight: 25, letterSpacing: -0.15 },
  strong: { fontFamily: font.strong, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: font.body, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: font.body, fontSize: 14.5, lineHeight: 21 },
  label: { fontFamily: font.medium, fontSize: 13.5, lineHeight: 18 },
  number: { fontFamily: font.display, fontSize: 32, lineHeight: 36, letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
} satisfies Record<string, TextStyle>;

export function T({ v = 'body', tone = 'ink', style, ...rest }: TextProps & { v?: keyof typeof VARIANTS; tone?: Tone }) {
  const c = useColors();
  const heading = v === 'display' || v === 'hero' || v === 'title' || v === 'heading';
  return <Text accessibilityRole={heading ? 'header' : undefined} {...rest} style={[VARIANTS[v], { color: c[tone] }, style]} />;
}

type Kind = 'primary' | 'secondary' | 'quiet' | 'danger';
export function Button({ label, onPress, kind = 'primary', icon, busy, disabled, small, style, testID }: { label: string; onPress: () => void; kind?: Kind; icon?: IconName; busy?: boolean; disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle>; testID?: string }) {
  const c = useColors();
  const off = disabled || busy;
  const look = { primary: { bg: c.ink, fg: c.onInk }, secondary: { bg: c.sunken, fg: c.ink }, quiet: { bg: 'transparent', fg: c.ink }, danger: { bg: c.badSoft, fg: c.bad } }[kind];
  return (
    <Press testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off} onPress={onPress} style={style}
      inner={({ pressed }) => ({ minHeight: small ? 46 : 54, borderRadius: radius.pill, paddingHorizontal: small || kind === 'quiet' ? 16 : 22, paddingVertical: small ? 9 : 13, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: kind === 'quiet' && pressed ? c.sunken : look.bg, opacity: disabled ? 0.42 : 1 })}>
      {busy ? <ActivityIndicator size="small" color={look.fg} /> : icon ? <Icon name={icon} size={small ? 17 : 19} color={look.fg} /> : null}
      <Text style={[VARIANTS.strong, small && { fontSize: 15, lineHeight: 20 }, { color: look.fg, textAlign: 'center', flexShrink: 1 }]}>{label}</Text>
    </Press>
  );
}

export function IconButton({ icon, label, onPress, tone = 'ink', size = 20, disabled, filled }: { icon: IconName; label: string; onPress: () => void; tone?: Tone; size?: number; disabled?: boolean; filled?: boolean }) {
  const c = useColors();
  return (
    <Press accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} hitSlop={4} depth={0.88}
      inner={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: filled || pressed ? c.sunken : 'transparent', opacity: disabled ? 0.38 : 1 })}>
      <Icon name={icon} size={size} tone={tone} />
    </Press>
  );
}

const lift = (c: Colors) => ({ boxShadow: `0 1px 1px ${c.shadow}, 0 14px 36px ${c.shadow}` });
export function Card({ children, style, tone }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'plain' | 'sunken' }) {
  const c = useColors();
  return <View style={[{ backgroundColor: tone === 'sunken' ? c.sunken : c.surface, borderRadius: radius.l, padding: 20, gap: space.m }, tone !== 'sunken' && lift(c), style]}>{children}</View>;
}
/** A card that opens something. */
export function PressCard({ children, label, onPress, style, inner, testID }: { children: ReactNode; label: string; onPress: () => void; style?: StyleProp<ViewStyle>; inner?: StyleProp<ViewStyle>; testID?: string }) {
  const c = useColors();
  return <Press testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={style} inner={[{ backgroundColor: c.surface, borderRadius: radius.l, padding: 20, gap: space.m, flexGrow: 1 }, lift(c), inner]}>{children}</Press>;
}

/** Rows in one card, separated by hairlines. */
export function List({ children }: { children: ReactNode }) {
  return <Card style={{ paddingVertical: space.xs, paddingHorizontal: 0, gap: 0, overflow: 'hidden' }}>{children}</Card>;
}
export function Row({ title, detail, over, icon, left, right, onPress, last, chevron = !!onPress, titleTone }: { title: string; detail?: string; /** A quiet line above the title. */ over?: string; icon?: IconName; left?: ReactNode; right?: ReactNode; onPress?: () => void; last?: boolean; chevron?: boolean; titleTone?: Tone }) {
  const c = useColors();
  const body = (
    <>
      {icon ? <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: c.sunken }}><Icon name={icon} size={19} tone={titleTone ?? 'ink'} /></View> : left}
      <View style={{ flex: 1, gap: 2 }}>
        {over ? <T v="label" tone="inkFaint">{over}</T> : null}
        <T v="strong" tone={titleTone}>{title}</T>
        {detail ? <T v="small" tone="inkSoft">{detail}</T> : null}
      </View>
      {right}
      {chevron ? <Icon name="caret-right" size={16} tone="inkFaint" /> : null}
    </>
  );
  const layout: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 14, minHeight: 64, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.line };
  if (!onPress) return <View style={layout}>{body}</View>;
  return <Press depth={0.985} accessibilityRole="button" accessibilityLabel={[over, title, detail].filter(Boolean).join('. ')} onPress={onPress} inner={({ pressed }) => [layout, pressed && { backgroundColor: c.sunken }]}>{body}</Press>;
}

/** One choice out of a few. The highlight slides to the chosen one. */
export function Choices<V extends string | number | boolean>({ options, value, onChange, label }: { options: readonly { value: V; label: string }[]; value: V; onChange: (v: V) => void; label: string }) {
  const c = useColors();
  const still = useReducedMotion();
  const [width, setWidth] = useState(0);
  const each = Math.max(0, width - 8) / options.length;
  const index = options.findIndex((o) => o.value === value);
  const at = useSharedValue(index);
  useEffect(() => {
    at.set(still ? index : withSpring(index, SPRING));
  }, [at, index, still]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: at.get() * each }] }), [each]);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', backgroundColor: c.sunken, borderRadius: radius.pill, padding: 4 }}>
      {width && index >= 0 ? <Animated.View style={[{ position: 'absolute', top: 4, bottom: 4, left: 4, width: each, borderRadius: radius.pill, backgroundColor: c.scheme === 'dark' ? c.raised : c.surface }, lift(c), thumb]} /> : null}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={String(o.value)} accessibilityRole="radio" accessibilityLabel={o.label} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange(o.value)}
            style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
            <T v="label" tone={on ? 'ink' : 'inkSoft'} style={[{ textAlign: 'center' }, on && { fontFamily: font.strong }]}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** On or off. The knob slides and warms the track. */
export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const c = useColors();
  const still = useReducedMotion();
  const at = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    at.set(still ? (value ? 1 : 0) : withSpring(value ? 1 : 0, SPRING));
  }, [at, still, value]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: at.get() * 22 }] }));
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} aria-checked={value} hitSlop={8} onPress={() => onChange(!value)} style={{ width: 54, height: 32, borderRadius: 16, padding: 3, backgroundColor: value ? c.ink : c.scheme === 'dark' ? c.raised : '#7F979E' }}>
      <Animated.View style={[{ width: 26, height: 26, borderRadius: 13, backgroundColor: value ? c.onInk : '#FFFFFF' }, knob]} />
    </Pressable>
  );
}

const NOTICE = { info: { icon: 'info', fg: 'inkSoft', bg: 'sunken' }, good: { icon: 'check-circle', fg: 'good', bg: 'goodSoft' }, warn: { icon: 'warning', fg: 'warn', bg: 'warnSoft' }, bad: { icon: 'warning-circle', fg: 'bad', bg: 'badSoft' } } as const;
export function Notice({ kind = 'info', children, action }: { kind?: keyof typeof NOTICE; children: string; action?: { label: string; onPress: () => void } }) {
  const c = useColors();
  const n = NOTICE[kind];
  return (
    <View accessibilityRole={kind === 'bad' ? 'alert' : undefined} accessibilityLiveRegion="polite" style={{ backgroundColor: c[n.bg], borderRadius: radius.m, padding: 16, gap: space.m }}>
      <View style={{ flexDirection: 'row', gap: 11 }}>
        <Icon name={n.icon} size={20} tone={n.fg} solid={kind !== 'info'} />
        <T v="small" style={{ flex: 1 }}>{children}</T>
      </View>
      {action ? <Button small label={action.label} onPress={action.onPress} style={{ alignSelf: 'flex-start' }} /> : null}
    </View>
  );
}

export function Field({ label, hint, style, ...rest }: TextInputProps & { label: string; hint?: string }) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 7 }}>
      <T v="label" tone="inkSoft">{label}</T>
      <TextInput {...rest} accessibilityLabel={label} placeholderTextColor={c.inkFaint} onFocus={(e) => { setFocused(true); rest.onFocus?.(e); }} onBlur={(e) => { setFocused(false); rest.onBlur?.(e); }}
        style={[VARIANTS.body, { color: c.ink, backgroundColor: c.sunken, borderRadius: radius.m, borderWidth: 2, borderColor: focused ? c.ink : 'transparent', paddingHorizontal: 16, paddingVertical: 13, minHeight: 54, outlineWidth: 0 }, style]} />
      {hint ? <T v="small" tone="inkFaint">{hint}</T> : null}
    </View>
  );
}

/** Fills up to its value when it appears. */
export function Meter({ value, label, color, track, height = 8 }: { value: number; label: string; color?: string; track?: string; height?: number }) {
  const c = useColors();
  const still = useReducedMotion();
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  const at = useSharedValue(still ? pct : 0);
  useEffect(() => {
    at.set(still ? pct : withTiming(pct, { duration: 1100, easing: SOFT }));
  }, [at, pct, still]);
  const fill = useAnimatedStyle(() => ({ width: `${at.get()}%` }));
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: pct }} style={{ height, borderRadius: height / 2, backgroundColor: track ?? c.sunken, overflow: 'hidden' }}>
      <Animated.View style={[{ height, borderRadius: height / 2, backgroundColor: color ?? c.series }, fill]} />
    </View>
  );
}

export function Section({ title, children, action }: { title: string; children: ReactNode; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 28, gap: 12 }}>
        <T v="heading" style={{ flexShrink: 1 }}>{title}</T>
        {action ? (
          <Press accessibilityRole="button" accessibilityLabel={action.label} onPress={action.onPress} hitSlop={12} inner={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><T v="label" tone="inkSoft">{action.label}</T><Icon name="caret-right" size={13} tone="inkSoft" /></Press>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** Grouped children count one by one, so the space between them stays the same everywhere. */
const partsOf = (children: ReactNode): ReactNode[] => Children.toArray(children).flatMap((c) => (isValidElement<{ children?: ReactNode }>(c) && c.type === Fragment ? partsOf(c.props.children) : [c]));
/** Each part of a page comes up after the one above it. */
export function Stagger({ children, start = 0 }: { children: ReactNode; start?: number }) {
  return partsOf(children).map((child, i) => <Rise key={`${i}${isValidElement(child) ? child.key : ''}`} index={start + i}>{child}</Rise>);
}

export function Screen({ title, subtitle, back, right, hero, children, footer, onRefresh, refreshing }: { title?: string; subtitle?: string; back?: boolean | (() => void); right?: ReactNode; /** Full width, under the status bar. The page then continues as a sheet over it. */ hero?: ReactNode; children: ReactNode; footer?: ReactNode; onRefresh?: () => void; refreshing?: boolean }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const goBack = useGoBack();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.inkSoft} progressViewOffset={insets.top} /> : undefined} contentContainerStyle={{ flexGrow: 1 }}>
        {hero}
        <View style={[{ flexGrow: 1, paddingTop: hero ? 28 : insets.top + space.m, paddingBottom: insets.bottom + space.xxxl, paddingHorizontal: 20, alignItems: 'center', backgroundColor: c.bg }, hero ? { marginTop: -30, borderTopLeftRadius: 32, borderTopRightRadius: 32 } : null]}>
          <View style={{ width: '100%', maxWidth: CONTENT_WIDTH, gap: 28 }}>
            {back || right ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginLeft: -8, marginBottom: -14 }}>
                {back ? <IconButton icon="arrow-left" label="Back" onPress={typeof back === 'function' ? back : goBack} /> : <View />}
                {right}
              </View>
            ) : null}
            {title ? (
              <Rise style={{ gap: 6 }}>
                <T v="hero">{title}</T>
                {subtitle ? <T tone="inkSoft">{subtitle}</T> : null}
              </Rise>
            ) : null}
            <Stagger start={title ? 1 : 0}>{children}</Stagger>
          </View>
        </View>
      </ScrollView>
      {footer ? <View style={{ paddingHorizontal: 20, paddingTop: space.m, paddingBottom: insets.bottom + space.m, alignItems: 'center', backgroundColor: c.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, boxShadow: `0 -10px 40px ${c.shadow}` }}><View style={{ width: '100%', maxWidth: CONTENT_WIDTH }}>{footer}</View></View> : null}
    </View>
  );
}

/** A page opened directly from a link has nothing to go back to. */
export function useGoBack() {
  const router = useRouter();
  return useCallback(() => (router.canGoBack() ? router.back() : router.replace('/')), [router]);
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  const c = useColors();
  return <View accessibilityLabel={label} accessibilityRole="progressbar" style={{ paddingVertical: 56, alignItems: 'center' }}><ActivityIndicator color={c.inkSoft} /></View>;
}
export function Failed({ error, retry }: { error: unknown; retry: () => void }) {
  return <Notice kind="bad" action={{ label: 'Try again', onPress: retry }}>{error instanceof Error ? error.message : 'Something went wrong.'}</Notice>;
}

interface Question {
  title: string;
  body?: string;
  actions: { label: string; kind?: Kind; value: string }[];
}
type Ask = (q: Question) => Promise<string | null>;
const DialogContext = createContext<Ask>(async () => null);
/** Asks something and resolves with the chosen action, or null when dismissed. Works the same on phones and in browsers. */
export const useAsk = () => use(DialogContext);

export function DialogProvider({ children }: { children: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<{ q: Question; resolve: (v: string | null) => void } | null>(null);
  const ask = useCallback<Ask>((q) => new Promise((resolve) => setOpen({ q, resolve })), []);
  const close = (v: string | null) => {
    open?.resolve(v);
    setOpen(null);
  };
  return (
    <DialogContext value={useMemo(() => ask, [ask])}>
      {children}
      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => close(null)} statusBarTranslucent>
        <Pressable accessibilityLabel="Close" onPress={() => close(null)} style={{ flex: 1, backgroundColor: c.scrim, alignItems: 'center', justifyContent: 'flex-end', padding: 12, paddingBottom: insets.bottom + 12, cursor: 'auto' } as ViewStyle}>
          {open ? (
            <Rise from={60} style={{ width: '100%', maxWidth: 460 }}>
              <Pressable accessibilityViewIsModal onPress={() => undefined} style={{ backgroundColor: c.surface, borderRadius: 32, padding: 24, gap: space.m, cursor: 'auto' } as ViewStyle}>
                <T v="title">{open.q.title}</T>
                {open.q.body ? <T tone="inkSoft">{open.q.body}</T> : null}
                <View style={{ gap: space.s, marginTop: space.m }}>
                  {open.q.actions.map((a) => <Button key={a.value} label={a.label} kind={a.kind ?? 'secondary'} onPress={() => close(a.value)} />)}
                </View>
              </Pressable>
            </Rise>
          ) : null}
        </Pressable>
      </Modal>
    </DialogContext>
  );
}

export type { Colors };
