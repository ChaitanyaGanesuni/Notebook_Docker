import { randomBytes } from "node:crypto";

const ALPHABET = "23456789abcdefghijkmnpqrstuvwxyz";

/** Unguessable, URL-safe and easy to read aloud. */
export function newId(prefix: string): string {
  return `${prefix}_${[...randomBytes(16)].map((b) => ALPHABET[b % ALPHABET.length]).join("")}`;
}
