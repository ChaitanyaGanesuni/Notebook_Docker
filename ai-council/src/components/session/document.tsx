import type { ReactNode } from "react";
import type { Deliverable } from "@/database/records";
import { formatMoney, summariseBudget } from "@/execution/finance";
import type { BudgetContent, DocumentContent } from "@/execution/schemas";
import { Projection } from "./projection";

/** One finished document. All text is rendered as text, never as HTML. */
export function DocumentView({ item, author }: { item: Deliverable; author: string }) {
  const { content } = item;
  return (
    <article className="space-y-6">
      <p className="prose-line text-soft">{content.data.statement}</p>
      {content.kind === "document" && <Sections data={content.data} />}
      {content.kind === "budget" && <Budget data={content.data} />}
      {content.kind === "projection" && <Projection data={content.data} />}
      {content.data.assumptions.length > 0 && (
        <section>
          <h3 className="mb-1 font-semibold">Assumptions to check</h3>
          <ul className="list-disc space-y-1 pl-5 text-soft marker:text-faint">
            {content.data.assumptions.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </section>
      )}
      <p className="text-sm text-faint">Draft by {author}. Read it before you rely on it.</p>
    </article>
  );
}

function Sections({ data }: { data: DocumentContent }) {
  return data.sections.map((s, i) => (
    <section key={i} className="space-y-3">
      <h3 className="text-lg font-semibold">{s.heading}</h3>
      {s.paragraphs.map((p, j) => (
        <p key={j} className="prose-line">
          {p}
        </p>
      ))}
      {s.bullets.length > 0 && (
        <ul className="prose-line list-disc space-y-1 pl-5 marker:text-faint">
          {s.bullets.map((b, j) => (
            <li key={j}>{b}</li>
          ))}
        </ul>
      )}
      {s.table && (
        <Table head={s.table.columns}>
          {s.table.rows.map((row, j) => (
            <tr key={j} className="border-t border-line align-top">
              {s.table!.columns.map((_, k) => (
                <td key={k} className="min-w-28 py-2 pr-4">
                  {row[k] ?? ""}
                </td>
              ))}
            </tr>
          ))}
        </Table>
      )}
      {s.code && (
        <pre className="overflow-x-auto rounded-lg border border-line bg-night p-3 text-[0.82rem] leading-relaxed">
          <code>{s.code.text}</code>
        </pre>
      )}
    </section>
  ));
}

function Budget({ data }: { data: BudgetContent }) {
  const sum = summariseBudget(data);
  const money = (n: number) => formatMoney(n, data.currency);
  const largest = Math.max(...sum.byCategory.map((c) => c.total), 1);
  const facts: [string, string][] = [
    [`Total for ${data.months} ${data.months === 1 ? "month" : "months"}`, money(sum.total)],
    ["Essential only", money(sum.essentialTotal)],
    ...(sum.remaining === null ? [] : ([[sum.remaining < 0 ? "Over budget by" : "Left over", money(Math.abs(sum.remaining))]] as [string, string][])),
  ];
  return (
    <>
      <dl className="flex flex-wrap gap-x-8 gap-y-3">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-faint">{label}</dt>
            <dd className={`text-2xl font-semibold tabular-nums ${label.startsWith("Over") ? "text-reject" : ""}`}>{value}</dd>
          </div>
        ))}
      </dl>
      <section>
        <h3 className="mb-2 font-semibold">Where it goes</h3>
        <ul className="space-y-2.5">
          {sum.byCategory.map((c) => (
            <li key={c.category}>
              <p className="mb-1 text-sm text-soft">{c.category}</p>
              <div className="flex items-center gap-2">
                <div className="h-3 min-w-0.5 rounded-r bg-chart-expected" style={{ width: `${(c.total / largest) * 72}%` }} />
                <span className="text-sm tabular-nums">{money(c.total)}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <Table head={["Item", "How often", "Quantity", "Unit cost", "Total", "Basis"]}>
        {data.lines.map((l, i) => (
          <tr key={i} className="border-t border-line align-top">
            <td className="min-w-36 py-2 pr-4">
              {l.item}
              {!l.essential && <span className="block text-xs text-faint">Optional</span>}
            </td>
            <td className="py-2 pr-4">{l.frequency === "monthly" ? "Monthly" : "Once"}</td>
            <td className="py-2 pr-4 tabular-nums">{l.quantity}</td>
            <td className="py-2 pr-4 tabular-nums">{money(l.unit_cost)}</td>
            <td className="py-2 pr-4 tabular-nums">{money(sum.lines[i].total)}</td>
            <td className="min-w-48 py-2 text-faint">{l.basis}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}

function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[0.92rem]">
        <thead className="text-sm text-faint">
          <tr>
            {head.map((h, i) => (
              <th key={i} className="py-1.5 pr-4 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
