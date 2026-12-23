import { database } from "@/database";

/** For uptime checks. Open to everyone, so it says nothing except whether the app can work. */
export async function GET(): Promise<Response> {
  try {
    await (await database()).get("SELECT 1 AS ok");
    return Response.json({ status: "ok" });
  } catch (error) {
    console.error("Health check failed:", error);
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}
