import { z } from "zod";
import { KEY_NAMES, type KeyName } from "@/providers/registry";
import { encryptSecret } from "@/security/secrets";
import { notFound, readBody, route } from "@/server/http";
import { settingsView } from "@/server/settings";

const schema = z.object({
  value: z
    .string()
    .trim()
    .min(8, "That key looks too short.")
    .max(500)
    .regex(/^[\x21-\x7e]+$/, "A key cannot contain spaces or special characters."),
});

function keyName(name: string): KeyName {
  if (!KEY_NAMES.includes(name as KeyName)) throw notFound("key");
  return name as KeyName;
}

/** Saves a key encrypted. No route ever returns one: only its last four characters are kept readable. */
export const PUT = route<{ name: string }>(
  async ({ request, repo, params }) => {
    const name = keyName(params.name);
    const { value } = await readBody(request, schema, 4000);
    await repo.saveSecret(name, encryptSecret(value), `…${value.slice(-4)}`);
    return Response.json(await settingsView(repo));
  },
  { perMinute: 20 },
);

export const DELETE = route<{ name: string }>(async ({ repo, params }) => {
  await repo.deleteSecret(keyName(params.name));
  return Response.json(await settingsView(repo));
});
