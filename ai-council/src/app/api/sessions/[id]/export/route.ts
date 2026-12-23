import { readSettings } from "@/lib/settings";
import { loadBundle, reportFilename } from "@/reports/bundle";
import { REPORT_FORMATS, renderReport, type ReportFormat } from "@/reports";
import { ApiError, route } from "@/server/http";
import { requireSession } from "@/server/sessions";

export const GET = route<{ id: string }>(
  async ({ request, repo, params }) => {
    const format = new URL(request.url).searchParams.get("format") as ReportFormat;
    if (!Object.hasOwn(REPORT_FORMATS, format)) throw new ApiError(422, "invalid_input", "Choose pdf, md, json or xlsx.");
    const session = await requireSession(repo, params.id);
    const settings = readSettings(await repo.rawSettings());
    const file = await renderReport(await loadBundle(repo, session, settings.exports), format);
    const filename = reportFilename(session, format);
    await repo.addReport(session.id, format, filename);
    return new Response(new Uint8Array(file), {
      headers: {
        "Content-Type": REPORT_FORMATS[format],
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(file.length),
        "Cache-Control": "private, no-store",
      },
    });
  },
  { perMinute: 30 },
);
