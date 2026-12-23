import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { authRequired, checkPasscode, COOKIE_NAME, issueCookie } from "@/security/auth";
import { hitLimit } from "@/security/rate-limit";
import { ApiError, readBody, toResponse } from "@/server/http";

const schema = z.object({ name: z.string().trim().max(60).optional(), passcode: z.string().min(1, "Enter your passcode.").max(200) });

export async function POST(request: NextRequest): Promise<Response> {
  try {
    if (!authRequired()) throw new ApiError(409, "no_passcode", "This server does not use a passcode.");
    // One shared limit: a forwarded address is easy to fake, so it cannot be the only key.
    const limits = [hitLimit("login|all", 60, 15 * 60_000), hitLimit(`login|${request.headers.get("x-forwarded-for") ?? "direct"}`, 10, 15 * 60_000)];
    const blocked = limits.find((l) => !l.allowed);
    if (blocked) throw new ApiError(429, "too_many_requests", `Too many attempts. Try again in ${Math.ceil(blocked.retryAfterSeconds / 60)} minutes.`);

    const { name, passcode } = await readBody(request, schema, 2000);
    const owner = checkPasscode(name || undefined, passcode);
    if (!owner) throw new ApiError(401, "wrong_passcode", name ? "That name and passcode do not match." : "That passcode is not right.");

    const { value, maxAge } = issueCookie(owner);
    const secure = request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
    (await cookies()).set(COOKIE_NAME, value, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge });
    return Response.json({ ok: true });
  } catch (error) {
    return toResponse(error);
  }
}
