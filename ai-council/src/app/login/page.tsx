import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { configuredUsers, COOKIE_NAME, LOCAL_OWNER, readCookie } from "@/security/auth";

export const metadata: Metadata = { title: "Sign in" };

/** Only paths inside this app, so a crafted link cannot send someone elsewhere after signing in. */
function safePath(next: unknown): string {
  return typeof next === "string" && /^\/(?![/\\])/.test(next) ? next : "/";
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const next = safePath((await searchParams).next);
  const users = configuredUsers();
  if (users.size === 0 || readCookie((await cookies()).get(COOKIE_NAME)?.value)) redirect(next);
  const named = [...users.keys()].some((name) => name !== LOCAL_OWNER);
  return <LoginForm next={next} askName={named} nameOptional={users.has(LOCAL_OWNER)} />;
}
