import { beforeEach, expect, it, vi } from "vitest";

/** A server that knows one session. Access tokens end when `expire` is called. */
function server() {
  const s = { token: 0, renewals: 0, signedIn: true, online: true, expire: () => void s.token++ };
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (!s.online) throw new TypeError("Failed to fetch");
    if (url === "/api/v1/auth/refresh") {
      s.renewals++;
      return s.signedIn ? reply(200, { access_token: `t${s.token}` }) : reply(401, { error: { code: "not_authenticated", message: "Sign in." } });
    }
    const sent = (init.headers as Record<string, string>).Authorization;
    return sent === `Bearer t${s.token}` ? reply(200, []) : reply(401, { error: { code: "not_authenticated", message: "Sign in." } });
  });
  return s;
}

// Every test starts like a freshly opened page.
let client: typeof import("./api");
beforeEach(async () => {
  vi.resetModules();
  client = await import("./api");
});

it("renews an expired session once, however many requests need it", async () => {
  const s = server();
  await Promise.all([client.api.documents(""), client.api.workspaces()]);
  expect(s.renewals).toBe(1);
  s.expire();
  await Promise.all([client.api.documents(""), client.api.workspaces(), client.api.activity()]);
  expect(s.renewals).toBe(2);
});

it("says when the session is over instead of trying for ever", async () => {
  const s = server();
  const ended = vi.fn();
  client.onSessionEnd(ended);
  await client.api.documents("");
  s.signedIn = false;
  s.expire();
  await expect(client.api.documents("")).rejects.toMatchObject({ code: "not_authenticated" });
  expect(ended).toHaveBeenCalledOnce();
  expect(s.renewals).toBe(2);
});

it("does not take a lost connection for the end of the session", async () => {
  const s = server();
  const ended = vi.fn();
  client.onSessionEnd(ended);
  s.online = false;
  await expect(client.api.documents("")).rejects.toMatchObject({ code: "offline" });
  expect(ended).not.toHaveBeenCalled();
  s.online = true;
  await expect(client.api.documents("")).resolves.toEqual([]);
});
