import { NextResponse, type NextRequest } from "next/server";
import { authorise, COOKIE_NAME } from "@/security/auth";

const OPEN_PATHS = new Set(["/login", "/api/login", "/api/health"]);

/** Turns strangers away before any page is rendered. API routes check again themselves. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (OPEN_PATHS.has(pathname)) return NextResponse.next();

  const access = authorise({ method: request.method, headers: request.headers, cookie: request.cookies.get(COOKIE_NAME)?.value });
  if (access.ok) return NextResponse.next();
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: { code: access.code, message: access.message } }, { status: access.status });
  }
  if (access.code === "login_required") {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  }
  return new NextResponse(access.message, { status: access.status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

export const config = {
  matcher: ["/((?!_next/|icons/|favicon.ico|manifest.webmanifest|sw.js|offline.html).*)"],
};
