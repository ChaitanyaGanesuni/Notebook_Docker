import { cookies } from "next/headers";
import { COOKIE_NAME } from "@/security/auth";
import { route } from "@/server/http";

export const POST = route(async () => {
  (await cookies()).delete(COOKIE_NAME);
  return Response.json({ ok: true });
});
