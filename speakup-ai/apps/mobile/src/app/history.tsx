import type { SessionMode } from '@speakup/shared';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { MODE_NAME, SessionList } from '@/features/SessionList';
import { useHistory } from '@/lib/queries';
import { Button, Failed, Loading, Notice, Screen } from '@/ui';

const FILTERS = [undefined, 'CONVERSATION', 'WORKPLACE', 'INTERVIEW', 'THINK', 'SPEECH'] as const;

export default function History() {
  const [mode, setMode] = useState<SessionMode>();
  const q = useHistory(mode);
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Screen back title="All sessions" onRefresh={() => void q.refetch()} refreshing={q.isRefetching && !q.isFetchingNextPage}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {FILTERS.map((f) => <Button key={f ?? 'all'} kind={f === mode ? 'primary' : 'secondary'} label={f ? MODE_NAME[f] : 'All'} onPress={() => setMode(f)} style={{ minHeight: 44, paddingVertical: 8, paddingHorizontal: 16 }} />)}
      </ScrollView>
      {q.isPending ? <Loading /> : q.error ? <Failed error={q.error} retry={() => void q.refetch()} /> : items.length ? <SessionList sessions={items} /> : <Notice>{mode ? `No ${MODE_NAME[mode].toLowerCase()} sessions yet.` : 'Your finished sessions appear here.'}</Notice>}
      {q.hasNextPage ? <Button kind="secondary" label="Show older" busy={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} /> : null}
    </Screen>
  );
}
