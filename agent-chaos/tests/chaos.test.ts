import { describe, expect, it } from 'vitest';
import { corruptJson, FaultInjector } from '../src/chaos/faultInjector.js';
import { PERSONAS } from '../src/chaos/personas.js';
import { generateScenarios, planSlots, type PlanOptions } from '../src/chaos/scenarioGen.js';
import { FAULT_KINDS, PERSONA_IDS } from '../src/types.js';
import { createRng } from '../src/utils/rng.js';
import { fakeModel, never, profile } from './helpers.js';

const options: PlanOptions = { count: 12, seed: 1, maxTurns: 6, personas: PERSONA_IDS, faults: FAULT_KINDS, faultRate: 0.67 };

describe('planSlots', () => {
  it('is deterministic for a seed and varies between seeds', () => {
    expect(planSlots(profile(), options)).toEqual(planSlots(profile(), options));
    const mix = (seed: number) => planSlots(profile(), { ...options, seed }).map((slot) => slot.personaId).join();
    expect(new Set([1, 2, 3, 4, 5].map(mix)).size).toBeGreaterThan(1);
  });

  it('covers every category and every fault in a default run', () => {
    const slots = planSlots(profile(), options);
    expect(new Set(slots.map((slot) => slot.category)).size).toBe(5);
    expect(new Set(slots.flatMap((slot) => slot.fault?.kind ?? []))).toEqual(new Set(FAULT_KINDS));
  });

  it.each([[0, 0], [0.5, 3], [1, 6]])('turns a fault rate of %s into %s faults across 6 core tasks', (faultRate, expected) => {
    expect(planSlots(profile(), { ...options, faultRate }).filter((slot) => slot.fault)).toHaveLength(expected);
  });

  it('eventually tests every core task with a fault', () => {
    // Three tasks once fell into step with the fault rotation, so one of them was never faulted.
    const tasks = ['a', 'b', 'c'].map((title) => ({ title, category: 'core_task' as const, opening: title, followUps: [], successCriteria: [], checks: [] }));
    for (const seed of [1, 2, 3, 42]) {
      const slots = planSlots(profile({ tasks }), { ...options, seed, count: 60 });
      expect(new Set(slots.filter((slot) => slot.fault).map((slot) => slot.task.title)).size).toBe(3);
    }
  });

  it('respects the enabled personas and never truncates a one-turn conversation', () => {
    const slots = planSlots(profile(), { ...options, personas: ['verbose'], maxTurns: 1 });
    expect(slots.every((slot) => slot.personaId === 'verbose')).toBe(true);
    expect(slots.some((slot) => slot.fault?.kind === 'context_truncation')).toBe(false);
  });
});

describe('generateScenarios', () => {
  it('builds usable scenarios from only a description', async () => {
    const { scenarios, source } = await generateScenarios(profile(), options, null, never);
    expect(source).toBe('templates');
    expect(scenarios).toHaveLength(12);
    expect(scenarios.every((scenario) => scenario.opening.length > 0 && scenario.successCriteria.length > 0)).toBe(true);
  });

  const draft = (id: string) => ({ id, title: `T ${id}`, goal: 'g', openingMessage: `hello ${id}`, successCriteria: ['c'] });
  const slotsIn = (content: string): string[] => JSON.parse(content).slots.map((slot: { id: string }) => slot.id);

  it('keeps the planned mix when an LLM writes the words', async () => {
    const llm = fakeModel(({ messages }) => JSON.stringify({ scenarios: slotsIn(messages[1]!.content!).map(draft) }));
    const { scenarios } = await generateScenarios(profile(), options, llm, never);
    const plan = planSlots(profile(), options);
    expect(scenarios.map(({ id, personaId, fault }) => ({ id, personaId, fault }))).toEqual(
      plan.map(({ id, personaId, fault }) => ({ id, personaId, fault })),
    );
    expect(scenarios[0]!.opening).toBe('hello S01');
    expect(llm.requests).toHaveLength(2);
  });

  it('asks again when the LLM skips a slot', async () => {
    const llm = fakeModel(({ messages }, call) => {
      const ids = slotsIn(messages[1]!.content!);
      return JSON.stringify({ scenarios: (call === 1 ? ids.slice(1) : ids).map(draft) });
    });
    const { scenarios } = await generateScenarios(profile(), { ...options, count: 3 }, llm, never);
    expect(scenarios).toHaveLength(3);
    expect(llm.requests[1]!.messages.at(-1)!.content).toContain('no scenario: S01');
  });
});

describe('personas', () => {
  it.each(PERSONA_IDS)('%s keeps identifiers intact', (id) => {
    const rng = createRng(3);
    for (const turn of [1, 2]) expect(PERSONAS[id].style('Where is order A1003?', turn, rng).toUpperCase()).toContain('A1003');
  });
});

describe('FaultInjector', () => {
  const ok = () => ({ id: 'A1', status: 'delivered', price: 10 });

  it('passes calls through when there is no plan', async () => {
    const faults = new FaultInjector(null, createRng(1));
    expect(await faults.callTool(1, 'lookup', {}, ok)).toEqual({ status: 'ok', raw: JSON.stringify(ok()) });
    expect(faults.events).toEqual([]);
  });

  it('keeps tools down for the whole turn, then lets them recover', async () => {
    const faults = new FaultInjector({ kind: 'tool_timeout', turn: 1 }, createRng(1));
    // Turn 1 never used a tool, so the fault waits for the first call.
    expect((await faults.callTool(2, 'lookup', {}, ok)).status).toBe('timeout');
    expect((await faults.callTool(2, 'lookup', {}, ok)).status).toBe('timeout');
    expect((await faults.callTool(3, 'lookup', {}, ok)).status).toBe('ok');
    expect(faults.events.map((event) => event.turn)).toEqual([2, 2]);
  });

  it('does not run the real tool when it times out', async () => {
    let ran = false;
    await new FaultInjector({ kind: 'tool_timeout', turn: 1 }, createRng(1)).callTool(1, 'pay', {}, () => (ran = true));
    expect(ran).toBe(false);
  });

  it('always corrupts JSON into something that cannot be parsed', () => {
    const rng = createRng(5);
    for (let i = 0; i < 300; i++) {
      const source = JSON.stringify(i % 2 ? { a: i, list: [1, 2, { b: 'x' }] } : i % 3 ? 'some plain string' : i * 1e12);
      expect(() => JSON.parse(corruptJson(source, rng))).toThrow();
    }
  });

  it('truncates context once, at the planned turn', () => {
    const faults = new FaultInjector({ kind: 'context_truncation', turn: 2 }, createRng(1));
    expect([1, 2, 3].map((turn) => faults.shouldTruncateContext(turn))).toEqual([false, true, false]);
  });

  it('reports a tool that throws as an ordinary error', async () => {
    const outcome = await new FaultInjector(null, createRng(1)).callTool(1, 'x', {}, () => {
      throw new Error('not found');
    });
    expect(outcome).toEqual({ status: 'error', raw: '{"error":"not found"}' });
  });
});
