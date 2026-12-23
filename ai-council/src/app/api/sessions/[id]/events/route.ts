import type { CouncilEvent } from "@/database/records";
import type { Repository } from "@/database/repository";
import { liveSessions, type LiveMessage, type LiveState } from "@/orchestration/live";
import { route } from "@/server/http";
import { requireSession } from "@/server/sessions";
import { sleep } from "@/providers/gateway";

export const maxDuration = 300;

const HEARTBEAT_MS = 15_000;
const POLL_MS = 1_500;

/**
 * The live room. Sends what the browser has missed, then everything as it
 * happens. Reconnecting browsers send the number of the last event they saw,
 * so a dropped mobile connection loses nothing.
 */
export const GET = route<{ id: string }>(async ({ request, repo, params }) => {
  const session = await requireSession(repo, params.id);
  const after = Number(request.headers.get("last-event-id") ?? new URL(request.url).searchParams.get("after") ?? 0) || 0;

  const encoder = new TextEncoder();
  let cleanUp = () => {};
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      let last = after;
      const write = (text: string) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          open = false;
        }
      };
      const send = (message: LiveMessage) => write(`data: ${JSON.stringify(message)}\n\n`);
      const sendEvent = (event: CouncilEvent) => {
        if (event.seq <= last) return;
        last = event.seq;
        write(`id: ${event.seq}\ndata: ${JSON.stringify({ t: "event", event } satisfies LiveMessage)}\n\n`);
      };
      const heartbeat = setInterval(() => write(": keep-alive\n\n"), HEARTBEAT_MS);
      let leave = () => {};
      const finish = () => {
        clearInterval(heartbeat);
        leave();
        if (!open) return;
        open = false;
        controller.close();
      };
      cleanUp = () => {
        open = false;
        finish();
      };
      request.signal.addEventListener("abort", cleanUp, { once: true });
      write("retry: 2000\n\n");

      try {
        const live = liveSessions.get(session.id);
        if (live) {
          // Join first and hold messages back while the past is read, so nothing falls in between.
          const waiting: LiveMessage[] = [];
          let caughtUp = false;
          const deliver = (message: LiveMessage) => {
            if (message.t === "event") sendEvent(message.event);
            else send(message);
            if (message.t === "state" && message.state.status !== "running") finish();
          };
          const joined = live.subscribe((message) => (caughtUp ? deliver(message) : void waiting.push(message)));
          leave = joined.leave;
          send({ t: "state", state: joined.state });
          for (const event of await repo.events(session.id, last)) sendEvent(event);
          for (const turn of joined.turns) send({ t: "start", turn });
          caughtUp = true;
          for (const message of waiting) deliver(message);
          return;
        }
        await follow(repo, session.id, () => open, () => last, sendEvent, (state) => send({ t: "state", state }));
        finish();
      } catch (error) {
        console.error("Live stream failed:", error);
        finish();
      }
    },
    cancel() {
      cleanUp();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
});

/** Used when the meeting runs in another server process, or has already ended: reads the record instead. */
async function follow(
  repo: Repository,
  id: string,
  isOpen: () => boolean,
  last: () => number,
  sendEvent: (event: CouncilEvent) => void,
  sendState: (state: LiveState) => void,
): Promise<void> {
  let previous = "";
  while (isOpen()) {
    const session = await repo.session(id);
    if (!session) return;
    const events = await repo.events(id, last());
    for (const event of events) sendEvent(event);
    const state: LiveState = {
      status: session.status,
      stage: session.stage,
      round: events.at(-1)?.round ?? 0,
      usage: await repo.usage(id),
      error: session.error,
    };
    const text = JSON.stringify(state);
    if (text !== previous) sendState(state);
    previous = text;
    if (session.status !== "running") return;
    await sleep(POLL_MS);
  }
}
