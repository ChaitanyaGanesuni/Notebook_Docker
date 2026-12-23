import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { createContext, use, useCallback, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, Text, TextInput, View, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CONTENT_WIDTH, font, radius, space, useColors, type Colors } from './theme';

export type IconName = ComponentProps<typeof Feather>['name'];
type Tone = 'ink' | 'inkSoft' | 'inkFaint' | 'warm' | 'good' | 'warn' | 'bad' | 'onInk';

const VARIANTS = {
  hero: { fontFamily: font.display, fontSize: 32, lineHeight: 37, letterSpacing: -0.6 },
  title: { fontFamily: font.display, fontSize: 25, lineHeight: 31, letterSpacing: -0.4 },
  heading: { fontFamily: font.heading, fontSize: 18, lineHeight: 24, letterSpacing: -0.15 },
  strong: { fontFamily: font.strong, fontSize: 16, lineHeight: 23 },
  body: { fontFamily: font.body, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: font.body, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  number: { fontFamily: font.display, fontSize: 28, lineHeight: 32, letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
} satisfies Record<string, TextStyle>;

export function T({ v = 'body', tone = 'ink', style, ...rest }: TextProps & { v?: keyof typeof VARIANTS; tone?: Tone }) {
  const c = useColors();
  const heading = v === 'hero' || v === 'title' || v === 'heading';
  return <Text accessibilityRole={heading ? 'header' : undefined} {...rest} style={[VARIANTS[v], { color: c[tone] }, style]} />;
}

export const Icon = ({ name, size = 20, tone = 'ink', color }: { name: IconName; size?: number; tone?: Tone; color?: string }) => {
  const c = useColors();
  // Drawn with a font, so without this a screen reader would try to read the symbol.
  return <Feather name={name} size={size} color={color ?? c[tone]} aria-hidden accessible={false} importantForAccessibility="no" />;
};

type Kind = 'primary' | 'secondary' | 'quiet' | 'danger';
export function Button({ label, onPress, kind = 'primary', icon, busy, disabled, style, testID }: { label: string; onPress: () => void; kind?: Kind; icon?: IconName; busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; testID?: string }) {
  const c = useColors();
  const off = disabled || busy;
  const look = { primary: { bg: c.ink, fg: c.onInk, line: c.ink }, secondary: { bg: c.surface, fg: c.ink, line: c.line }, quiet: { bg: 'transparent', fg: c.ink, line: 'transparent' }, danger: { bg: c.surface, fg: c.bad, line: c.line } }[kind];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        { minHeight: 50, borderRadius: radius.m, paddingHorizontal: kind === 'quiet' ? space.m : 20, paddingVertical: 12, flexDirection: 'row', gap: space.s, alignItems: 'center', justifyContent: 'center', backgroundColor: look.bg, borderWidth: 1, borderColor: look.line, opacity: disabled ? 0.45 : pressed ? 0.78 : 1 },
        style,
      ]}>
      {busy ? <ActivityIndicator size="small" color={look.fg} /> : icon ? <Icon name={icon} size={18} color={look.fg} /> : null}
      <Text style={[VARIANTS.strong, { color: look.fg, textAlign: 'center', flexShrink: 1 }]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, tone = 'ink', size = 22, disabled, filled }: { icon: IconName; label: string; onPress: () => void; tone?: Tone; size?: number; disabled?: boolean; filled?: boolean }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} hitSlop={4}
      style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: filled ? c.sunken : pressed ? c.sunken : 'transparent', opacity: disabled ? 0.4 : pressed ? 0.75 : 1 })}>
      <Icon name={icon} size={size} tone={tone} />
    </Pressable>
  );
}

export function Card({ children, style, tone }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'plain' | 'sunken' }) {
  const c = useColors();
  return <View style={[{ backgroundColor: tone === 'sunken' ? c.sunken : c.surface, borderRadius: radius.l, padding: 20, gap: space.m }, tone !== 'sunken' && { boxShadow: `0 1px 2px ${c.shadow}, 0 8px 24px ${c.shadow}` }, style]}>{children}</View>;
}

/** Rows in one card, separated by hairlines. */
export function List({ children }: { children: ReactNode }) {
  return <Card style={{ paddingVertical: space.xs, paddingHorizontal: 0, gap: 0, overflow: 'hidden' }}>{children}</Card>;
}
export function Row({ title, detail, icon, right, onPress, last, chevron = !!onPress, titleTone }: { title: string; detail?: string; icon?: IconName; right?: ReactNode; onPress?: () => void; last?: boolean; chevron?: boolean; titleTone?: Tone }) {
  const c = useColors();
  const body = (
    <>
      {icon ? <Icon name={icon} size={20} tone="inkSoft" /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <T v="strong" tone={titleTone}>{title}</T>
        {detail ? <T v="small" tone="inkSoft">{detail}</T> : null}
      </View>
      {right}
      {chevron ? <Icon name="chevron-right" size={18} tone="inkFaint" /> : null}
    </>
  );
  const layout: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 14, minHeight: 60, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.line };
  if (!onPress) return <View style={layout}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={detail ? `${title}. ${detail}` : title} onPress={onPress} style={({ pressed }) => [layout, pressed && { backgroundColor: c.sunken }]}>
      {body}
    </Pressable>
  );
}

export function Choices<V extends string | number | boolean>({ options, value, onChange, label }: { options: readonly { value: V; label: string }[]; value: V; onChange: (v: V) => void; label: string }) {
  const c = useColors();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', backgroundColor: c.sunken, borderRadius: radius.m, padding: 4, gap: 2 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={String(o.value)} accessibilityRole="radio" accessibilityLabel={o.label} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange(o.value)}
            style={{ flex: 1, minHeight: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, backgroundColor: on ? c.surface : 'transparent' }}>
            <T v="label" tone={on ? 'ink' : 'inkSoft'} style={{ textAlign: 'center' }}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

const NOTICE = { info: { icon: 'info', fg: 'inkSoft', bg: 'sunken' }, good: { icon: 'check-circle', fg: 'good', bg: 'goodSoft' }, warn: { icon: 'alert-triangle', fg: 'warn', bg: 'warnSoft' }, bad: { icon: 'alert-circle', fg: 'bad', bg: 'badSoft' } } as const;
export function Notice({ kind = 'info', children, action }: { kind?: keyof typeof NOTICE; children: string; action?: { label: string; onPress: () => void } }) {
  const c = useColors();
  const n = NOTICE[kind];
  return (
    <View accessibilityRole={kind === 'bad' ? 'alert' : undefined} accessibilityLiveRegion="polite" style={{ backgroundColor: c[n.bg], borderRadius: radius.m, padding: 14, gap: space.s }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ paddingTop: 1 }}><Icon name={n.icon} size={18} tone={n.fg} /></View>
        <T v="small" style={{ flex: 1 }}>{children}</T>
      </View>
      {action ? <Button kind="secondary" label={action.label} onPress={action.onPress} style={{ minHeight: 44, alignSelf: 'flex-start' }} /> : null}
    </View>
  );
}

export function Field({ label, hint, style, ...rest }: TextInputProps & { label: string; hint?: string }) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T v="label" tone="inkSoft">{label}</T>
      <TextInput {...rest} accessibilityLabel={label} placeholderTextColor={c.inkFaint} onFocus={(e) => { setFocused(true); rest.onFocus?.(e); }} onBlur={(e) => { setFocused(false); rest.onBlur?.(e); }}
        style={[VARIANTS.body, { color: c.ink, backgroundColor: c.surface, borderRadius: radius.m, borderWidth: 1.5, borderColor: focused ? c.ink : c.line, paddingHorizontal: 14, paddingVertical: 12, minHeight: 50, outlineWidth: 0 }, style]} />
      {hint ? <T v="small" tone="inkFaint">{hint}</T> : null}
    </View>
  );
}

export function Meter({ value, label, color }: { value: number; label: string; color?: string }) {
  const c = useColors();
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: pct }} style={{ height: 8, borderRadius: 4, backgroundColor: c.sunken, overflow: 'hidden' }}>
      <View style={{ width: `${pct}%`, height: 8, borderRadius: 4, backgroundColor: color ?? c.series }} />
    </View>
  );
}

export function Section({ title, children, action }: { title: string; children: ReactNode; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={{ gap: space.m }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 }}>
        <T v="heading">{title}</T>
        {action ? (
          <Pressable accessibilityRole="button" onPress={action.onPress} hitSlop={12}><T v="label" tone="inkSoft" style={{ textDecorationLine: 'underline' }}>{action.label}</T></Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

export function Screen({ title, subtitle, back, right, children, footer, onRefresh, refreshing }: { title?: string; subtitle?: string; back?: boolean | (() => void); right?: ReactNode; children: ReactNode; footer?: ReactNode; onRefresh?: () => void; refreshing?: boolean }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const goBack = useGoBack();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView keyboardShouldPersistTaps="handled" refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.inkSoft} /> : undefined}
        contentContainerStyle={{ paddingTop: insets.top + space.l, paddingBottom: insets.bottom + space.xxxl, paddingHorizontal: 20, alignItems: 'center' }}>
        <View style={{ width: '100%', maxWidth: CONTENT_WIDTH, gap: space.xl }}>
          {back || right ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginLeft: -12, marginBottom: -space.s }}>
              {back ? <IconButton icon="arrow-left" label="Back" onPress={typeof back === 'function' ? back : goBack} /> : <View />}
              {right}
            </View>
          ) : null}
          {title ? (
            <View style={{ gap: 6 }}>
              <T v="title">{title}</T>
              {subtitle ? <T tone="inkSoft">{subtitle}</T> : null}
            </View>
          ) : null}
          {children}
        </View>
      </ScrollView>
      {footer ? <View style={{ paddingHorizontal: 20, paddingTop: space.m, paddingBottom: insets.bottom + space.m, alignItems: 'center', borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.bg }}><View style={{ width: '100%', maxWidth: CONTENT_WIDTH }}>{footer}</View></View> : null}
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
        <Pressable accessibilityLabel="Close" onPress={() => close(null)} style={{ flex: 1, backgroundColor: c.scrim, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <Pressable accessibilityViewIsModal onPress={() => undefined} style={{ width: '100%', maxWidth: 400, backgroundColor: c.surface, borderRadius: radius.l, padding: 24, gap: space.m, cursor: 'auto' } as ViewStyle}>
            <T v="heading">{open?.q.title}</T>
            {open?.q.body ? <T tone="inkSoft">{open.q.body}</T> : null}
            <View style={{ gap: space.s, marginTop: space.s }}>
              {open?.q.actions.map((a) => <Button key={a.value} label={a.label} kind={a.kind ?? 'secondary'} onPress={() => close(a.value)} />)}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </DialogContext>
  );
}

export type { Colors };
