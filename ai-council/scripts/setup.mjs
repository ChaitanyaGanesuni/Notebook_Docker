// Creates .env.local with a random passcode, once. Safe to run again: it never changes an existing file.
import { randomInt } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const FILE = ".env.local";
if (!existsSync(FILE)) {
  // No letters or digits that are easy to confuse when typed on a phone.
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  const word = () => Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join("");
  writeFileSync(FILE, `# Written by npm run setup. See .env.example for everything you can set here.\nAPP_PASSCODE=${[word(), word(), word()].join("-")}\n`, { mode: 0o600 });
}
const passcode = /^APP_PASSCODE=(.+)$/m.exec(readFileSync(FILE, "utf8"))?.[1];
console.log(passcode ? `\n  Your passcode: ${passcode}\n  It is saved in ${FILE}.\n` : `\n  ${FILE} exists and sets no APP_PASSCODE, so the app will answer only on this device.\n`);
