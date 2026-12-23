"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CouncilEvent } from "@/database/records";
import { api } from "@/lib/client";
import type { LiveMessage, LiveState, LiveTurn } from "@/orchestration/live";
import type { SessionView } from "@/server/sessions";

export interface LiveTurnView extends LiveTurn {
  /** The words are complete and the finished record is about to arrive. */
  ended: boolean;
}

export interface Live {
  view: SessionView;
  state: LiveState;
  turns: LiveTurnView[];
  connection: "idle" | "live" | "reconnecting";
  /** Call after telling the server to start, so the page follows along. */
  follow: () => void;
  refresh: () => Promise<void>;
}

const turnKey = (event: CouncilEvent) => (event.agentId ? `${event.stage}:${event.round}:${event.agentId}` : null);

function initialState(view: SessionView): LiveState {
  const { session, events, usage } = view;
  return { status: session.status, stage: session.stage, round: events.at(-1)?.round ?? 0, usage, error: session.error };
}

/**
 * Follows a session. While the council is working the browser holds one open
 * connection and shows exactly what the server sends. After a dropped
 * connection it asks for everything after the last event it has.
 */
export function useLive(initial: SessionView): Live {
  const [view, setView] = useState(initial);
  const [state, setState] = useState(() => initialState(initial));
  const [turns, setTurns] = useState<Record<string, LiveTurnView>>({});
  const [connection, setConnection] = useState<Live["connection"]>("idle");
  const [attempt, setAttempt] = useState(0);
  const lastSeq = useRef(initial.events.at(-1)?.seq ?? 0);
  const id = initial.session.id;

  const refresh = useCallback(async () => {
    const next = await api<SessionView>(`/api/sessions/${id}`);
    lastSeq.current = next.events.at(-1)?.seq ?? 0;
    setView(next);
    setState(initialState(next));
  }, [id]);

  const follow = useCallback(() => {
    setState((s) => ({ ...s, status: "running", error: null }));
    setAttempt((n) => n + 1);
  }, []);

  const running = state.status === "running";
  useEffect(() => {
    if (!running) return;
    let closed = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const source = new EventSource(`/api/sessions/${id}/events?after=${lastSeq.current}`);

    source.onopen = () => {
      setConnection("live");
      // The server repeats what is in progress, so old partial text is dropped.
      setTurns({});
    };
    source.onmessage = ({ data }) => {
      const message = JSON.parse(data) as LiveMessage;
      switch (message.t) {
        case "state":
          if (message.state.status === "running") setState(message.state);
          else {
            closed = true;
            source.close();
            setConnection("idle");
            setTurns({});
            // One last read picks up the verdict, council and title together.
            refresh().catch(() => setState(message.state));
          }
          break;
        case "event": {
          const { event } = message;
          if (event.seq <= lastSeq.current) break;
          lastSeq.current = event.seq;
          setView((v) => ({ ...v, events: [...v.events, event] }));
          const key = turnKey(event);
          if (key && event.type !== "notice") setTurns(({ [key]: _done, ...rest }) => rest);
          break;
        }
        case "start":
          setTurns((t) => ({ ...t, [message.turn.key]: { ...message.turn, ended: false } }));
          break;
        case "delta":
          setTurns((t) => (t[message.key] ? { ...t, [message.key]: { ...t[message.key], text: t[message.key].text + message.text } } : t));
          break;
        case "reset":
          setTurns((t) => (t[message.key] ? { ...t, [message.key]: { ...t[message.key], text: "" } } : t));
          break;
        case "end":
          setTurns((t) => (t[message.key] ? { ...t, [message.key]: { ...t[message.key], ended: true } } : t));
          break;
      }
    };
    source.onerror = () => {
      if (closed) return;
      setConnection("reconnecting");
      // The browser retries by itself unless the server refused. Then it is up to us.
      if (source.readyState === EventSource.CLOSED) retry = setTimeout(() => setAttempt((n) => n + 1), 3000);
    };
    return () => {
      closed = true;
      clearTimeout(retry);
      source.close();
    };
  }, [running, attempt, id, refresh]);

  return { view, state, turns: Object.values(turns).sort((a, b) => a.startedAt - b.startedAt), connection, follow, refresh };
}
