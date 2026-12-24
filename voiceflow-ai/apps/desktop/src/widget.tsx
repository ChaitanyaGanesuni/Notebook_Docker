import { IconButton, InkText, Scene, applyTheme, cx } from "@voiceflow/ui";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Copy, CornerDownLeft, GripVertical, Maximize2, Mic, Pause, Play, RotateCcw, Square, TriangleAlert, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { api, levels, toError, type Session } from "./api";
import { canUseDevice } from "./components/ErrorNotice";
import { sceneMode, stageText, useElapsed } from "./components/Recorder";
import { clock, joinSubject, plainShortcut } from "./format";
import "./index.css";
import { connect, useApp } from "./store";

/** Errors here show in the widget itself, because it has no room for messages of its own. */
const run = (f: () => Promise<unknown>) => void f().catch((e) => console.warn(toError(e).message));

/** Room around the widget for its shadow. */
const EDGE = 14;
const MORPH = { type: "spring", stiffness: 380, damping: 32 } as const;

export function Widget() {
  const { boot, session } = useApp();
  useEffect(connect, []);
  const theme = boot?.settings.theme ?? "paper";
  useEffect(() => applyTheme(theme), [theme]);

  // One shape that changes from state to state. The content says how large it should be.
  const [key, body] = view(session, plainShortcut(boot?.settings.shortcut ?? ""));
  // The old content leaves after the new one arrives, and it may come back before it has left. So each is found by its key.
  const contents = useRef(new Map<string, HTMLDivElement>());
  const [size, setSize] = useState({ w: 0, h: 0 });
  const shown = useRef({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const content = contents.current.get(key);
    if (!content) return;
    const o = new ResizeObserver(() => content.offsetWidth && setSize({ w: Math.ceil(content.offsetWidth), h: Math.ceil(content.offsetHeight) }));
    o.observe(content);
    return () => o.disconnect();
  }, [key]);
  useEffect(() => {
    if (!size.w) return;
    const resize = (w: number, h: number) => run(() => api.resizeWidget(w + EDGE * 2, h + EDGE * 2));
    // The window is large enough for both shapes while one turns into the other, and then fits the new one.
    resize(Math.max(size.w, shown.current.w), Math.max(size.h, shown.current.h));
    shown.current = size;
    const t = setTimeout(() => resize(size.w, size.h), 520);
    return () => clearTimeout(t);
  }, [size]);

  return (
    <MotionConfig reducedMotion="user" transition={MORPH}>
      <div className="flex h-full items-end justify-center select-none" style={{ padding: EDGE }}>
        <motion.div
          initial={false}
          animate={size.w ? { width: size.w, height: size.h } : {}}
          className={cx("relative shrink-0 overflow-hidden rounded-[1.7rem] bg-raised shadow-[0_6px_14px_-4px_rgb(0_0_0/0.32),0_0_0_1px_var(--rule)]")}
        >
          <AnimatePresence initial={false}>
            <motion.div key={key} ref={(e) => void (e ? contents.current.set(key, e) : contents.current.delete(key))} className="absolute bottom-0 left-1/2 w-max" initial={{ opacity: 0, x: "-50%", y: 10, scale: 0.96 }} animate={{ opacity: 1, x: "-50%", y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12 } }}>
              {body}
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>
    </MotionConfig>
  );
}

const Grip = ({ className }: { className?: string }) => (
  <span onMouseDown={(e) => e.button === 0 && run(api.dragWidget)} title="Drag to move" className={cx("grid h-9 w-5 shrink-0 cursor-grab place-items-center text-control", className)}>
    <GripVertical size={14} className="pointer-events-none" />
  </span>
);

const Small = ({ label, onClick, children, className }: { label: string; onClick: () => void; children: ReactNode; className?: string }) => (
  <IconButton label={label} onClick={onClick} className={cx("!size-9", className)}>
    {children}
  </IconButton>
);

const Row = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cx("flex h-[54px] items-center gap-1 px-2", className)}>{children}</div>;
const Card = ({ children }: { children: ReactNode }) => <div className="w-[25.5rem] p-4">{children}</div>;

function Action({ main = false, onClick, children }: { main?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={cx("flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition duration-200 active:scale-95", main ? "bg-accent text-accent-ink hover:brightness-110" : "hover:bg-accent-wash")}>
      {children}
    </button>
  );
}

function view(s: Session | null, shortcut: string): [string, ReactNode] {
  switch (s?.phase) {
    case "recording":
    case "paused":
    case "processing":
      return ["take", <Take key="take" s={s} />];
    case "completed":
      return s.outcome!.delivered ? ["sent", <Sent key="sent" text={s.outcome!.delivery} />] : ["done", <Done key="done" s={s} />];
    case "error":
      return ["error", <Failed key="error" s={s} />];
    default:
      return ["idle", <Idle key="idle" shortcut={shortcut} />];
  }
}

function Idle({ shortcut }: { shortcut: string }) {
  return (
    <Row className="group">
      <button type="button" aria-label="Start dictating" onClick={() => run(() => api.start({ fromWidget: true }))} className="flex h-10 items-center gap-2.5 rounded-full pr-2 text-sm font-semibold">
        <span className="sun size-10 group-hover:scale-105">
          <Mic size={19} />
        </span>
        {shortcut}
      </button>
      <Grip />
    </Row>
  );
}

/** Recording and processing share one small landscape, so the voice settles in the place where it was heard. */
function Take({ s }: { s: Session }) {
  const elapsed = useElapsed(s);
  const working = s.phase === "processing";
  const paused = s.phase === "paused";
  return (
    <Row className="!pl-0">
      <Scene
        source={levels}
        mode={sceneMode(s)}
        horizon={0.86}
        origin={0.2}
        scale={0.2}
        className="h-[54px] w-44"
        middle={
          <motion.span className="absolute top-0 left-[9px] z-[1] size-9" initial={false} animate={{ y: working ? (s.stage === "transcribing" ? 9 + 22 * s.progress : 40) : 9 }} transition={{ type: "spring", stiffness: 70, damping: 16 }}>
            <button type="button" aria-label="Stop" title="Stop" disabled={working} data-live={working ? undefined : ""} onClick={() => run(api.stop)} className="sun size-9">
              {!working && <Square size={13} fill="currentColor" />}
            </button>
          </motion.span>
        }
      >
        <span className="absolute right-3 bottom-2.5 z-[4] text-[0.95rem] font-semibold tabular-nums" aria-label={working ? undefined : paused ? "Paused" : "Recording"}>
          {!working && clock(elapsed)}
        </span>
      </Scene>
      {working ? (
        <span className="min-w-28 px-2 text-sm font-semibold tabular-nums" role="status">
          {stageText(s)}…
        </span>
      ) : (
        <Small label={paused ? "Resume" : "Pause"} onClick={() => run(paused ? api.resume : api.pause)}>
          {paused ? <Play size={17} /> : <Pause size={17} />}
        </Small>
      )}
      <Small label={working ? "Cancel" : "Discard (Esc)"} onClick={() => run(api.cancel)}>
        <X size={18} />
      </Small>
      <Grip />
    </Row>
  );
}

function Sent({ text }: { text: string | null }) {
  return (
    <Row className="!pr-5">
      <span className="grid size-10 place-items-center rounded-full bg-accent text-accent-ink">
        <svg viewBox="0 0 24 24" className="check-draw size-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      </span>
      <span className="pl-1.5 text-sm font-semibold" role="status">
        {text}
      </span>
    </Row>
  );
}

function Done({ s }: { s: Session }) {
  const o = s.outcome!;
  const note = o.delivery ?? o.transform_error?.message ?? (o.unsupported.length ? `Check ${o.unsupported.join(", ")}. You didn’t say ${o.unsupported.length === 1 ? "it" : "them"}.` : o.shortened ? "Some of what you said may be missing here." : null);
  return (
    <Card>
      <div className="-mt-1 -mr-1 flex items-center">
        <Grip className="-ml-1.5" />
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-soft">{o.transform_error ? "Your raw transcript" : s.target ? `For ${s.target.app}` : "Ready"}</span>
        <Small label="Open in VoiceFlow" onClick={() => run(api.showMain)}>
          <Maximize2 size={15} />
        </Small>
        <Small label="Close" onClick={() => run(api.cancel)}>
          <X size={17} />
        </Small>
      </div>
      <div className="max-h-48 overflow-y-auto pt-1 pr-1 pb-5 [mask-image:linear-gradient(black_calc(100%-1.5rem),transparent)]">
        <InkText text={joinSubject(o.subject, o.text)} className="font-serif text-[1.12rem] leading-relaxed" />
      </div>
      {note && <p className={cx("mb-3 rounded-xl px-3 py-2 text-sm", o.transform_error ? "bg-voice-wash" : (o.unsupported.length || o.shortened) && !o.delivery ? "bg-marker" : "bg-accent-wash")}>{note}</p>}
      <div className="flex items-center gap-1">
        {s.target && (
          <Action main onClick={() => run(api.insert)}>
            <CornerDownLeft size={15} /> Insert
          </Action>
        )}
        <Action main={!s.target} onClick={() => run(api.copyResult)}>
          <Copy size={15} /> Copy
        </Action>
        {s.can_retry && (
          <Action onClick={() => run(() => api.retry())}>
            <RotateCcw size={15} /> Retry
          </Action>
        )}
      </div>
    </Card>
  );
}

function Failed({ s }: { s: Session }) {
  const boot = useApp((x) => x.boot);
  return (
    <Card>
      <div className="flex items-start gap-2.5">
        <TriangleAlert size={19} className="mt-0.5 shrink-0 text-voice" />
        <p className="min-w-0 flex-1" role="alert">
          {s.error?.message}
        </p>
        <Small label="Close" className="-mt-1.5 -mr-1" onClick={() => run(api.cancel)}>
          <X size={17} />
        </Small>
      </div>
      <div className="mt-3 flex items-center gap-1">
        {s.can_retry && (
          <Action main onClick={() => run(() => api.retry())}>
            Try again
          </Action>
        )}
        {canUseDevice(s, boot) && <Action onClick={() => run(() => api.retry(true))}>Use this computer</Action>}
        <Action onClick={() => run(api.showMain)}>Open VoiceFlow</Action>
      </div>
    </Card>
  );
}

const mount = document.getElementById("root");
if (mount) {
  const show = () => createRoot(mount).render(<Widget />);
  // The size follows the text, so the font comes first. Otherwise the widget changes its width a moment after it appears.
  document.fonts.load('600 1rem "Hanken Grotesk Variable"').then(show, show);
}
