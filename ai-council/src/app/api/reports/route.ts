import { route } from "@/server/http";

export const GET = route(async ({ repo }) => Response.json({ reports: await repo.reports(50) }));
