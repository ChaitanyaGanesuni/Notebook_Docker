import { IconButton, Mark, applyTheme, cx } from "@voiceflow/ui";
import { MotionConfig, motion } from "framer-motion";
import { Check, Copy, CornerDownLeft, GripVertical, Maximize2, Mic, Pause, Play, RotateCcw, Square, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { api, toError, type Session } from "./api";
import { canUseDevice } from "./components/ErrorNotice";
import { RecorderLine, stageText, useElapsed } from "./components/Recorder";
import { clock, joinSubject, plainShortcut } from "./format";
import "./index.css";
import { connect, useApp } from "./store";

/** Errors here show in the widget itself, because it has no room for messages of its own. */
const run = (f: () => Promise<unknown>) => void f().catch((e) => console.warn(toError(e).message));

export function Widget() {
  const { boot, session } = useApp();
  const root = useRef<HTMLDivElement>(null);
  useEffect(connect, []);
  const theme = boot?.settings.theme ?? "paper";
  useEffect(() => applyTheme(theme), [theme]);

  // The window follows the size of its content, plus room for the shadow.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const o = new ResizeObserver(() => run(() => api.resizeWidget(Math.ceil(el.offsetWidth), Math.ceil(el.offsetHeight))));
    o.observe(el);
    return () => o.disconnect();
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div ref={root} className="w-max p-2 select-none">
        <Body session={session} shortcut={plainShortcut(boot?.settings.shortcut ?? "")} />
      </div>
    </MotionConfig>
  );
}

function Shell({ children, wide = false, tone }: { children: ReactNode; wide?: boolean; tone?: "voice" }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.15 }}
      className={cx("border bg-raised", tone === "voice" ? "border-voice" : "border-control/60", wide ? "w-[25rem] rounded-2xl p-3" : "flex h-11 items-center gap-1 rounded-full px-1.5")}
    >
      {children}
    </motion.div>
  );
}

const Grip = () => (
  <span data-tauri-drag-region title="Drag to move" className="grid h-8 w-5 cursor-grab place-items-center text-control">
    <GripVertical size={14} className="pointer-events-none" />
  </span>
);

const Small = ({ label, onClick, children, className }: { label: string; onClick: () => void; children: ReactNode; className?: string }) => (
  <IconButton label={label} onClick={onClick} className={cx("!size-8 !rounded-full", className)}>
    {children}
  </IconButton>
);

function Body({ session: s, shortcut }: { session: Session | null; shortcut: string }) {
  const boot = useApp((x) => x.boot);
  const elapsed = useElapsed(s);
  switch (s?.phase) {
    case "recording":
    case "paused":
      return (
        <Shell tone="voice">
          <Grip />
          <span className={cx("mx-1 size-2.5 rounded-full bg-voice", s.phase === "recording" && "animate-pulse")} aria-hidden="true" />
          <span className="w-10 text-sm font-semibold tabular-nums" aria-label={s.phase === "paused" ? "Paused" : "Recording"}>
            {clock(elapsed)}
          </span>
          <RecorderLine session={s} className="h-8 !w-28" />
          <Small label={s.phase === "paused" ? "Resume" : "Pause"} onClick={() => run(s.phase === "paused" ? api.resume : api.pause)}>
            {s.phase === "paused" ? <Play size={15} /> : <Pause size={15} />}
          </Small>
          <Small label="Discard (Esc)" onClick={() => run(api.cancel)}>
            <X size={16} />
          </Small>
          <button type="button" onClick={() => run(api.stop)} className="flex h-8 items-center gap-1.5 rounded-full bg-voice px-3 text-sm font-semibold text-voice-ink">
            <Square size={11} fill="currentColor" /> Stop
          </button>
        </Shell>
      );
    case "processing":
      return (
        <Shell>
          <Grip />
          <Mark size={20} className="mx-1 animate-pulse text-accent" />
          <span className="px-1 text-sm font-semibold" role="status">
            {stageText(s)}…
          </span>
          <Small label="Cancel" onClick={() => run(api.cancel)}>
            <X size={16} />
          </Small>
        </Shell>
      );
    case "completed": {
      const o = s.outcome!;
      if (o.delivered) {
        return (
          <Shell>
            <Grip />
            <Check size={17} className="mx-1 text-accent" />
            <span className="pr-3 text-sm font-semibold" role="status">
              {o.delivery}
            </span>
          </Shell>
        );
      }
      return (
        <Shell wide>
          <div className="flex items-center gap-1">
            <Grip />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{o.transform_error ? "Your raw transcript" : s.target ? `For ${s.target.app}` : "Ready"}</span>
            <Small label="Open in VoiceFlow" onClick={() => run(async () => { await api.showMain(); })}>
              <Maximize2 size={14} />
            </Small>
            <Small label="Close" onClick={() => run(api.cancel)}>
              <X size={16} />
            </Small>
          </div>
          <p className="my-1.5 max-h-44 overflow-y-auto px-2 font-serif leading-relaxed whitespace-pre-wrap">{joinSubject(o.subject, o.text)}</p>
          {(o.transform_error || o.unsupported.length > 0 || o.delivery) && (
            <p className={cx("mx-1 mb-2 rounded-lg px-2.5 py-1.5 text-sm", o.transform_error ? "bg-voice-wash" : o.unsupported.length ? "bg-marker" : "bg-accent-wash")}>
              {o.delivery ?? (o.transform_error ? o.transform_error.message : `Check ${o.unsupported.join(", ")}. You didn’t say ${o.unsupported.length === 1 ? "it" : "them"}.`)}
            </p>
          )}
          <div className="flex items-center gap-1.5 px-1">
            {s.target && (
              <button type="button" onClick={() => run(api.insert)} className="flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-sm font-semibold text-accent-ink">
                <CornerDownLeft size={14} /> Insert
              </button>
            )}
            <button type="button" onClick={() => run(api.copyResult)} className="flex h-8 items-center gap-1.5 rounded-lg border border-control/60 px-3 text-sm font-semibold">
              <Copy size={14} /> Copy
            </button>
            {s.can_retry && (
              <button type="button" onClick={() => run(() => api.retry())} className="flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold hover:bg-accent-wash">
                <RotateCcw size={14} /> Retry
              </button>
            )}
          </div>
        </Shell>
      );
    }
    case "error":
      return (
        <Shell wide tone="voice">
          <div className="flex items-start gap-2">
            <TriangleAlert size={17} className="mt-0.5 ml-1 shrink-0 text-voice" />
            <p className="min-w-0 flex-1 text-sm" role="alert">
              {s.error?.message}
            </p>
            <Small label="Close" onClick={() => run(api.cancel)}>
              <X size={16} />
            </Small>
          </div>
          <div className="mt-2 flex items-center gap-1.5 pl-7">
            {s.can_retry && (
              <button type="button" onClick={() => run(() => api.retry())} className="h-8 rounded-lg bg-accent px-3 text-sm font-semibold text-accent-ink">
                Try again
              </button>
            )}
            {canUseDevice(s, boot) && (
              <button type="button" onClick={() => run(() => api.retry(true))} className="h-8 rounded-lg border border-control/60 px-3 text-sm font-semibold">
                Use this computer
              </button>
            )}
            <button type="button" onClick={() => run(api.showMain)} className="h-8 rounded-lg px-3 text-sm font-semibold hover:bg-accent-wash">
              Open VoiceFlow
            </button>
          </div>
        </Shell>
      );
    default:
      return (
        <Shell>
          <Grip />
          <button type="button" aria-label="Start dictating" onClick={() => run(() => api.start({ fromWidget: true }))} className="flex h-8 items-center gap-2 rounded-full pr-3 pl-1 text-sm font-semibold hover:bg-accent-wash">
            <span className="grid size-7 place-items-center rounded-full bg-accent text-accent-ink">
              <Mic size={15} />
            </span>
            {shortcut}
          </button>
        </Shell>
      );
  }
}

const mount = document.getElementById("root");
if (mount) createRoot(mount).render(<Widget />);
