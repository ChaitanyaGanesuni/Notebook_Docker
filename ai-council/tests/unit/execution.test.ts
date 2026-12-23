import { describe, expect, test } from "vitest";
import type { Task } from "@/database/records";
import { formatMoney, projectScenario, summariseBudget } from "@/execution/finance";
import { blockers, buildTasks, changeTask } from "@/execution/tasks";
import { niceTicks } from "@/components/session/projection";

const planned = (key: string, due_in_days: number, depends_on: string[] = [], external_action = false) => ({ key, name: `Do ${key}`, description: "d", priority: "high" as const, owner: "You", due_in_days, depends_on, external_action, success_check: "s" });
let n = 0;
const build = (...tasks: ReturnType<typeof planned>[]) => buildTasks({ statement: "s", tasks }, "2026-12-30", () => `id${++n}`);
const named = (tasks: Task[], key: string) => tasks.find((t) => t.name === `Do ${key}`)!;

describe("turning a plan into tasks", () => {
  test("dates cross month and year ends", () => expect(build(planned("a", 5))[0].deadline).toBe("2027-01-04"));

  test("nothing is due before what it waits for", () => {
    const tasks = build(planned("late", 1, ["early"]), planned("early", 10));
    expect(named(tasks, "late").deadline).toBe(named(tasks, "early").deadline);
    expect(tasks.map((t) => t.name)).toEqual(["Do early", "Do late"]);
    expect(blockers(named(tasks, "late"), tasks).map((t) => t.name)).toEqual(["Do early"]);
  });

  test("circular, unknown and repeated entries are dropped", () => {
    const tasks = build(planned("a", 1, ["b", "ghost", "a"]), planned("b", 2, ["a"]), planned("a", 9));
    expect(tasks).toHaveLength(2);
    expect(named(tasks, "a").dependsOn).toEqual([named(tasks, "b").id]);
    expect(named(tasks, "b").dependsOn).toEqual([]);
  });
});

describe("changing a task", () => {
  const [plain] = build(planned("x", 1));
  const [external] = build(planned("y", 1, [], true));

  test("nothing external starts without approval, by any route", () => {
    for (const patch of [{ status: "in_progress" as const }, { status: "done" as const }, { progress: 10 }, { progress: 100 }]) {
      expect(changeTask(external, patch, [external])).toMatchObject({ ok: false, code: "needs_approval" });
    }
    const approved = changeTask(external, { approved: true }, [external]);
    expect(approved).toMatchObject({ ok: true, task: { status: "todo", approvedAt: expect.any(String) } });
    if (!approved.ok) return;
    expect(changeTask(approved.task, { status: "in_progress" }, [external])).toMatchObject({ ok: true });
  });

  test("marking a started task as external stops it until it is approved", () => {
    const started = { ...plain, status: "in_progress" as const, progress: 20 };
    expect(changeTask(started, { externalAction: true }, [started])).toMatchObject({ ok: false, code: "needs_approval" });
  });

  test("status and progress stay in step", () => {
    const after = (patch: Parameters<typeof changeTask>[1], from: Task = plain) => {
      const change = changeTask(from, patch, [from]);
      return change.ok ? [change.task.status, change.task.progress] : change.code;
    };
    expect(after({ progress: 40 })).toEqual(["in_progress", 40]);
    expect(after({ progress: 100 })).toEqual(["done", 100]);
    expect(after({ status: "done" })).toEqual(["done", 100]);
    expect(after({ progress: 60 }, { ...plain, status: "done", progress: 100 })).toEqual(["in_progress", 60]);
    expect(after({ status: "todo" }, { ...plain, status: "done", progress: 100 })).toEqual(["todo", 0]);
  });

  test("tasks cannot wait for each other in a circle", () => {
    const tasks = build(planned("a", 1), planned("b", 2, ["a"]), planned("c", 3, ["b"]));
    expect(changeTask(named(tasks, "a"), { dependsOn: [named(tasks, "c").id] }, tasks)).toMatchObject({ ok: false, code: "circular" });
    expect(changeTask(named(tasks, "a"), { dependsOn: ["gone"] }, tasks)).toMatchObject({ ok: false, code: "unknown_dependency" });
  });
});

describe("money", () => {
  test("a budget adds up", () => {
    const line = (patch: object) => ({ item: "i", category: "Tools", frequency: "one_time" as const, quantity: 1, unit_cost: 100, basis: "b", essential: true, ...patch });
    const summary = summariseBudget({ statement: "s", title: "t", currency: "INR", months: 3, available: 1000, assumptions: [], lines: [line({ quantity: 3, unit_cost: 0.1 }), line({ frequency: "monthly", unit_cost: 200, category: "Ads", essential: false }), line({ unit_cost: 500 })] });
    expect(summary).toMatchObject({ oneTime: 500.3, monthly: 200, total: 1100.3, essentialTotal: 500.3, remaining: -100.3 });
    expect(summary.byCategory).toEqual([{ category: "Ads", total: 600 }, { category: "Tools", total: 500.3 }]);
  });

  const scenario = { price: 100, units_first_month: 10, monthly_growth_percent: 50, max_units: 20, variable_cost: 40, fixed_costs: 300, startup_cost: 1000, rationale: "r" };

  test("a projection grows to its limit and finds the payback month", () => {
    const result = projectScenario(scenario, 4);
    expect(result.months.map((m) => m.units)).toEqual([10, 15, 20, 20]);
    expect(result.months.map((m) => m.cash)).toEqual([-700, -100, 800, 1700]);
    expect(result).toMatchObject({ paybackMonth: 3, lowestCash: -1000, breakEvenUnits: 5, totalProfit: 1700 });
  });

  test("losing money on every sale never breaks even", () => {
    expect(projectScenario({ ...scenario, variable_cost: 120 }, 6)).toMatchObject({ breakEvenUnits: null, paybackMonth: null });
  });

  test("rupees use Indian grouping", () => {
    expect(formatMoney(1234567, "INR")).toBe("₹12,34,567");
    expect(formatMoney(12.5, "USD")).toBe("$12.50");
    expect(formatMoney(5, "not a code")).toContain("5");
  });

  test("chart axes use round steps that cover the data", () => {
    for (const [min, max] of [[-8500, 122700], [0, 7], [-3, -1], [0, 0], [0.001, 0.02]]) {
      const ticks = niceTicks(min, max);
      expect(ticks[0]).toBeLessThanOrEqual(min);
      expect(ticks.at(-1)!).toBeGreaterThanOrEqual(max);
      expect(ticks.length).toBeLessThan(12);
    }
  });
});
