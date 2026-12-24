import type { SessionDto } from '@speakup/shared';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { Icon, List, T, type IconName } from '@/ui';
import { Press } from '@/ui/motion';
import { useColors } from '@/ui/theme';
import { Voiceprint } from '@/ui/Voiceprint';

export const MODE_ICON: Record<SessionDto['mode'], IconName> = { CONVERSATION: 'chat-circle-dots', WORKPLACE: 'briefcase', INTERVIEW: 'user-focus', THINK: 'lightning', SPEECH: 'microphone-stage' };
export const MODE_NAME: Record<SessionDto['mode'], string> = { CONVERSATION: 'Conversation', WORKPLACE: 'Workplace', INTERVIEW: 'Interview', THINK: 'Think in English', SPEECH: 'Speech' };

export function when(iso: string): string {
  const then = new Date(iso);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86_400_000);
  const time = then.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return days === 0 ? `Today, ${time}` : days === 1 ? `Yesterday, ${time}` : then.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

const spoken = (ms: number) => {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
};

/** Every session is recognisable by the shape of the voice in it. */
export function SessionList({ sessions }: { sessions: SessionDto[] }) {
  const router = useRouter();
  const c = useColors();
  return (
    <List>
      {sessions.map((s, i) => {
        const detail = `${when(s.endedAt ?? s.startedAt)} · ${s.speakingMs ? `${spoken(s.speakingMs)} spoken` : `${s.wordCount} words`}`;
        return (
          <Press key={s.id} depth={0.985} accessibilityRole="button" accessibilityLabel={`${s.title}. ${detail}${s.overall !== null ? `. Score ${s.overall}` : ''}`} onPress={() => router.push(`/session/${s.id}`)}
            inner={({ pressed }) => [{ paddingHorizontal: 18, paddingVertical: 15, gap: 10, borderBottomWidth: i === sessions.length - 1 ? 0 : 1, borderBottomColor: c.line }, pressed && { backgroundColor: c.sunken }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View style={{ flex: 1, gap: 2 }}><T v="strong">{s.title}</T><T v="small" tone="inkSoft">{detail}</T></View>
              {s.overall !== null ? <T v="title">{s.overall}</T> : null}
            </View>
            {s.voiceprint.length ? <Voiceprint values={s.voiceprint} height={30} /> : <View aria-hidden style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name={MODE_ICON[s.mode]} size={16} tone="inkFaint" /><T v="label" tone="inkFaint">{MODE_NAME[s.mode]}</T></View>}
          </Press>
        );
      })}
    </List>
  );
}
