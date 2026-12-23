import type { ProviderDto, ProviderKindKey, ProviderSettingsDto } from '@speakup/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api, messageOf } from '@/lib/api';
import { useProviders } from '@/lib/queries';
import { Button, Card, Failed, Icon, Loading, Notice, Screen, Section, T } from '@/ui';
import { useColors } from '@/ui/theme';

const KINDS: { kind: ProviderKindKey; title: string; use: string; none: string }[] = [
  { kind: 'llm', title: 'Conversation and feedback', use: 'Reads your words, replies, and writes your feedback.', none: 'None set up. Conversations need one. Groq and Gemini have free tiers, or run a model on your own computer with Ollama. Add its key to the server’s .env file and restart the server.' },
  { kind: 'stt', title: 'Speech to text', use: 'Writes down what you say.', none: 'None set up. The app falls back to your phone’s or browser’s own speech recognition.' },
  { kind: 'tts', title: 'Partner’s voice', use: 'Reads the partner’s lines aloud.', none: 'None set up. Your phone or browser speaks instead.' },
  { kind: 'pronunciation', title: 'Pronunciation scoring', use: 'Scores each sound.', none: 'None set up. SpeakUp checks which words were recognised instead. Azure Speech adds scores for each sound.' },
];

export default function Providers() {
  const q = useProviders();
  const client = useQueryClient();
  const [error, setError] = useState<string>();
  if (q.isPending) return <Screen back title="AI providers"><Loading /></Screen>;
  if (!q.data) return <Screen back title="AI providers"><Failed error={q.error} retry={() => void q.refetch()} /></Screen>;
  const choose = async (kind: ProviderKindKey, provider: string | null) => {
    setError(undefined);
    try {
      client.setQueryData(['providers'], await api.json<ProviderSettingsDto>('PUT', `/providers/${kind}`, { provider }));
    } catch (err) {
      setError(messageOf(err));
    }
  };
  return (
    <Screen back title="AI providers" subtitle="These are the services your server has keys for. If the first one fails, the next takes over." onRefresh={() => void q.refetch()} refreshing={q.isRefetching}>
      {error ? <Notice kind="bad">{error}</Notice> : null}
      {KINDS.map((k) => {
        const list = q.data.available[k.kind];
        const chosen = q.data.selected[k.kind]?.provider ?? null;
        return (
          <Section key={k.kind} title={k.title}>
            <T v="small" tone="inkSoft" style={{ marginTop: -8 }}>{k.use}</T>
            {list.length === 0 ? <Notice kind={k.kind === 'llm' ? 'warn' : 'info'}>{k.none}</Notice> : (
              <Card style={{ gap: 4 }}>
                {list.length > 1 && k.kind !== 'pronunciation' ? <Option title="Automatic" detail={`Server order: ${list.map((p) => p.label).join(', then ')}`} on={chosen === null} onPress={() => void choose(k.kind, null)} /> : null}
                {list.map((p) => (
                  <View key={p.id}>
                    <Option title={p.label} detail={`${p.model} · ${p.runsOn === 'THIS_SERVER' ? 'runs on your server' : 'third party'}`} on={list.length === 1 || k.kind === 'pronunciation' ? true : chosen === p.id} onPress={list.length > 1 && k.kind !== 'pronunciation' ? () => void choose(k.kind, p.id) : undefined} />
                    {k.kind === 'llm' ? <Test p={p} /> : null}
                  </View>
                ))}
              </Card>
            )}
          </Section>
        );
      })}
      <T v="small" tone="inkFaint">Keys are set in the server’s .env file. They are never shown here or sent to this device.</T>
    </Screen>
  );
}

function Option({ title, detail, on, onPress }: { title: string; detail: string; on: boolean; onPress?: () => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="radio" aria-checked={on} accessibilityState={{ checked: on, disabled: !onPress }} accessibilityLabel={`${title}. ${detail}`} disabled={!onPress} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56 }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? c.ink : c.inkFaint, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.ink : 'transparent' }}>{on ? <Icon name="check" size={13} tone="onInk" /> : null}</View>
      <View style={{ flex: 1 }}><T v="strong">{title}</T><T v="small" tone="inkSoft">{detail}</T></View>
    </Pressable>
  );
}

function Test({ p }: { p: ProviderDto }) {
  const [state, setState] = useState<{ busy: boolean; result?: { ok: boolean; ms: number; message: string } }>({ busy: false });
  const run = async () => {
    setState({ busy: true });
    try {
      setState({ busy: false, result: await api.json('POST', `/providers/llm/${p.id}/test`) });
    } catch (err) {
      setState({ busy: false, result: { ok: false, ms: 0, message: messageOf(err) } });
    }
  };
  return (
    <View style={{ gap: 8, paddingLeft: 36, paddingBottom: 8 }}>
      <Button kind="secondary" label="Test it now" busy={state.busy} onPress={() => void run()} style={{ alignSelf: 'flex-start', minHeight: 44 }} />
      {state.result ? <Notice kind={state.result.ok ? 'good' : 'bad'}>{state.result.ok ? `Answered in ${(state.result.ms / 1000).toFixed(1)} s: “${state.result.message}”` : state.result.message}</Notice> : null}
    </View>
  );
}
