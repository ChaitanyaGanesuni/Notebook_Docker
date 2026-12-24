import { act, renderHook } from '@testing-library/react-native';
import { useWordsHeard } from '@/ui/SpokenLine';

const NOT_YET = { before: 0, words: [], ms: 0 };
const first = { before: 0, words: ['How', 'was', 'it?'], ms: 900 };
const second = { before: 0, words: ['I', 'love', 'that!'], ms: 900 };

describe('the words of a line being spoken', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('light up over the length of the sentence, and a new line starts dark', async () => {
    const seen: number[] = [];
    const { rerender } = await renderHook(({ voiced }: { voiced: typeof first | typeof NOT_YET | null }) => { seen.push(useWordsHeard(voiced)); }, { initialProps: { voiced: first as typeof first | typeof NOT_YET | null } });
    expect(seen[0]).toBe(0);
    await act(async () => { jest.advanceTimersByTime(1); });
    expect(seen.at(-1)).toBe(1);
    await act(async () => { jest.advanceTimersByTime(900); });
    expect(seen.at(-1)).toBe(3);

    await rerender({ voiced: null });
    expect(seen.at(-1)).toBe(Infinity);

    seen.length = 0;
    await rerender({ voiced: NOT_YET });
    await rerender({ voiced: second });
    expect(Math.max(...seen)).toBe(0);
  });

  it('carry on from the sentence before within one line', async () => {
    const { result, rerender } = await renderHook(({ voiced }: { voiced: typeof first }) => useWordsHeard(voiced), { initialProps: { voiced: first } });
    await act(async () => { jest.advanceTimersByTime(900); });
    await rerender({ voiced: { before: 3, words: ['Tell', 'me.'], ms: 500 } });
    expect(result.current).toBe(3);
    await act(async () => { jest.advanceTimersByTime(500); });
    expect(result.current).toBe(5);
  });
});
