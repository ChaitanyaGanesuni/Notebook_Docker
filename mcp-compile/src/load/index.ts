import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { ClaudeOptions } from "../ai/claude.ts";
import { type Api, UserError } from "../types.ts";
import { loadDocs } from "./docs.ts";
import { fetchText, isUrl } from "./fetch.ts";
import { isOpenApi, loadOpenApi, parseDocument } from "./openapi.ts";
import { isPostman, loadPostman } from "./postman.ts";

export interface SourceOptions {
  slug?: string;
  claude: ClaudeOptions | undefined;
  warn: (message: string) => void;
  progress: (message: string) => void;
}

/** GitHub's file pages are HTML; the file itself lives on another host. */
const rawUrl = (url: string) => url.replace(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\//, "https://raw.githubusercontent.com/$1/");

export async function loadApi(source: string, options: SourceOptions): Promise<{ api: Api; kind: string }> {
  // Links are often pasted without the https://.
  if (/^[a-z\d-]+(\.[a-z\d-]+)*\.[a-z]{2,}\//i.test(source) && !existsSync(source)) return loadApi(`https://${source}`, options);
  if (!isUrl(source)) {
    const text = await readFile(source, "utf8").catch((error: NodeJS.ErrnoException) => {
      throw new UserError(error.code === "ENOENT" ? `No such file: ${source}. Pass a spec file or an http(s) URL.` : `Can't read ${source}: ${error.message}`);
    });
    return parse(text, source, options);
  }
  const page = (await fetchText(rawUrl(source)))!;
  const doc = parseDocument(page.text);
  if (doc) return parse(page.text, page.url, options);
  return { api: await loadDocs(page, options), kind: "docs" };
}

async function parse(text: string, source: string, options: SourceOptions): Promise<{ api: Api; kind: string }> {
  const doc = parseDocument(text);
  if (doc && isOpenApi(doc)) return { api: await loadOpenApi(doc, source, options), kind: doc.swagger ? `Swagger ${doc.swagger}` : `OpenAPI ${doc.openapi}` };
  // Postman's API wraps collections in an envelope; its app exports them bare.
  const collection = doc?.collection ?? doc;
  if (collection && isPostman(collection)) return { api: loadPostman(collection, source, options), kind: "Postman collection" };
  throw new UserError(`${source} isn't an OpenAPI/Swagger spec or a Postman collection.`);
}
