import { route } from "@/server/http";

export const GET = route(async ({ repo }) => Response.json({ queries: await repo.researchHistory(100) }));
