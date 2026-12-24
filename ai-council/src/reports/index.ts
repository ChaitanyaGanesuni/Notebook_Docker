import { EXPORT_NOTE } from "@/lib/simulation";
import { buildReport } from "./blocks";
import type { ReportBundle } from "./bundle";
import { toMarkdown } from "./markdown";
import { toPdf } from "./pdf";
import { toXlsx } from "./xlsx";

export const REPORT_FORMATS = {
  pdf: "application/pdf",
  md: "text/markdown; charset=utf-8",
  json: "application/json; charset=utf-8",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
} as const;
export type ReportFormat = keyof typeof REPORT_FORMATS;

export async function renderReport(bundle: ReportBundle, format: ReportFormat): Promise<Buffer> {
  switch (format) {
    case "pdf":
      return toPdf(buildReport(bundle), bundle.options.pageSize);
    case "md":
      return Buffer.from(toMarkdown(buildReport(bundle)));
    case "xlsx":
      return toXlsx(bundle);
    case "json": {
      const { session, events, sources, queries, tasks, deliverables, usage } = bundle;
      const { leaseUntil: _lease, ...publicSession } = session;
      return Buffer.from(JSON.stringify({ format: "ai-council-session", version: 1, notice: EXPORT_NOTE, exportedAt: new Date().toISOString(), session: publicSession, events, sources, researchQueries: queries, tasks, deliverables, usage }, null, 2));
    }
  }
}
