import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { database } from "@/database";
import { Repository } from "@/database/repository";
import { authorise, COOKIE_NAME } from "@/security/auth";

/** Data access for pages. Checks access again, so a page never relies on the proxy alone. */
export async function pageRepo(): Promise<Repository> {
  const access = authorise({ method: "GET", headers: await headers(), cookie: (await cookies()).get(COOKIE_NAME)?.value });
  if (!access.ok) redirect("/login");
  return new Repository(await database(), access.owner);
}
