"use client";

/** A failed request, with a message written for the person using the app. */
export class RequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly hint?: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, options: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      headers: options.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new RequestError(0, "offline", "Could not reach the server.", "Check your connection and try again.");
  }
  const data = await response.json().catch(() => null);
  if (response.ok) return data as T;
  const error = data?.error ?? {};
  if (response.status === 401 && error.code === "login_required") {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
  }
  const { code = "server", message = "The server had a problem. Try again.", hint, ...details } = error;
  throw new RequestError(response.status, code, message, hint, details);
}

export function describeError(error: unknown): { message: string; hint?: string } {
  if (error instanceof RequestError) return { message: error.message, hint: error.hint };
  return { message: "Something went wrong in the app. Reload the page and try again." };
}

/** Fetches a file and hands it to the browser to save. A failure is reported, not saved as a file. */
export async function download(path: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(path);
  } catch {
    throw new RequestError(0, "offline", "Could not reach the server.", "Check your connection and try again.");
  }
  if (!response.ok) {
    const error = (await response.json().catch(() => null))?.error;
    throw new RequestError(response.status, error?.code ?? "server", error?.message ?? "The file could not be made.", error?.hint);
  }
  const name = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "ai-council";
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
