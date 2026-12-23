import type { SessionDto } from '@speakup/shared';
import { formatDuration } from '@speakup/shared';
import { useRouter } from 'expo-router';
import { List, Row, T, type IconName } from '@/ui';

export const MODE_ICON: Record<SessionDto['mode'], IconName> = { CONVERSATION: 'message-circle', WORKPLACE: 'briefcase', INTERVIEW: 'user-check', THINK: 'zap', SPEECH: 'radio' };
export const MODE_NAME: Record<SessionDto['mode'], string> = { CONVERSATION: 'Conversation', WORKPLACE: 'Workplace', INTERVIEW: 'Interview', THINK: 'Think in English', SPEECH: 'Speech' };

export function when(iso: string): string {
  const then = new Date(iso);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86_400_000);
  const time = then.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return days === 0 ? `Today, ${time}` : days === 1 ? `Yesterday, ${time}` : then.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export function SessionList({ sessions }: { sessions: SessionDto[] }) {
  const router = useRouter();
  return (
    <List>
      {sessions.map((s, i) => (
        <Row key={s.id} icon={MODE_ICON[s.mode]} title={s.title} detail={`${when(s.endedAt ?? s.startedAt)} · ${s.speakingMs ? `${formatDuration(s.speakingMs / 1000)} spoken` : `${s.wordCount} words`}`}
          right={s.overall !== null ? <T v="heading" accessibilityLabel={`Score ${s.overall}`}>{s.overall}</T> : null} onPress={() => router.push(`/session/${s.id}`)} last={i === sessions.length - 1} />
      ))}
    </List>
  );
}
