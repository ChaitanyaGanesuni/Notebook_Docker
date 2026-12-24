import { Button, Notice, Spinner } from "@voiceflow/ui";
import { open } from "@tauri-apps/plugin-dialog";
import { ArrowLeft, FileAudio } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, on, toError, type AppError, type Doc, type Segment, type TransformOutput } from "../api";
import { FixButton, SessionError } from "../components/ErrorNotice";
import { RecorderControls, RecorderLine } from "../components/Recorder";
import { Workbench } from "../components/Workbench";
import { when } from "../format";
import { attempt, busy, useApp, useBoot } from "../store";

interface Heard {
  text: string;
  segments: Segment[];
  transcriptionId: string | null;
}

export function Meetings() {
  const { has_ai, speech_goes_to } = useBoot();
  const { session, owner, setOwner, go, dataVersion } = useApp();
  const [consent, setConsent] = useState(false);
  const [file, setFile] = useState<{ name: string; progress: number } | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const [heard, setHeard] = useState<Heard | null>(null);
  const [notes, setNotes] = useState<TransformOutput | "writing" | null>(null);
  const [past, setPast] = useState<Doc[]>([]);
  const mine = owner === "meeting" ? session : null;

  useEffect(() => {
    api.documents("").then((d) => setPast(d.filter((x) => x.kind === "meeting")), () => {});
  }, [dataVersion, heard]);
  useEffect(() => on<number>("file-progress", (progress) => setFile((f) => f && { ...f, progress })), []);

  const present = async (h: Heard) => {
    setHeard(h);
    if (!has_ai) return setNotes(null);
    setNotes("writing");
    try {
      setNotes(await api.transform({ mode: "meeting_notes", text: h.text }, h.transcriptionId));
    } catch (e) {
      setError(toError(e));
      setNotes(null);
    }
  };

  const taken = useRef(0);
  useEffect(() => {
    const o = mine?.phase === "completed" ? mine.outcome : null;
    if (!mine || !o || taken.current === mine.take) return;
    taken.current = mine.take;
    void (async () => {
      const t = o.transcription_id ? await attempt(() => api.transcription(o.transcription_id!)) : undefined;
      void attempt(api.cancel);
      await present({ text: o.raw_text, segments: t?.segments ?? [], transcriptionId: o.transcription_id });
    })();
  }, [mine]); // eslint-disable-line react-hooks/exhaustive-deps

  const record = () => {
    setError(null);
    setOwner("meeting");
    void attempt(() => api.start({ meeting: true, consent }));
  };
  const upload = async () => {
    const path = await open({ multiple: false, filters: [{ name: "Audio", extensions: ["wav", "mp3", "m4a", "mp4", "aac", "flac", "ogg", "opus", "webm", "mkv"] }] });
    if (typeof path !== "string") return;
    setError(null);
    setFile({ name: path.split(/[\\/]/).pop()!, progress: 0 });
    try {
      const t = await api.transcribeFile(path, true, consent);
      setFile(null);
      await present({ text: t.raw_text, segments: t.segments, transcriptionId: t.id || null });
    } catch (e) {
      const err = toError(e);
      if (err.code !== "cancelled") setError(err);
      setFile(null);
    }
  };

  if (heard) {
    if (notes === "writing") {
      return (
        <div className="m-auto grid justify-items-center gap-3" role="status">
          <Spinner />
          <p className="font-serif text-xl">Writing the notes…</p>
        </div>
      );
    }
    return (
      <Result
        heard={heard}
        notes={notes}
        error={error}
        onBack={() => {
          setHeard(null);
          setNotes(null);
          setError(null);
        }}
      />
    );
  }

  const active = busy(mine);
  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_16rem]">
      <div className="grid content-start gap-5">
        <h1 className="text-3xl">Meetings</h1>
        <section className="paper grid gap-6 rounded-2xl border border-rule p-8 shadow-sheet">
          {active ? (
            <RecorderLine session={mine} className="h-28" />
          ) : (
            <>
              <p className="max-w-[56ch] font-serif text-xl leading-snug">Record a conversation or choose an audio file. You get a transcript with times, then a summary, decisions, action items and open questions.</p>
              <label className="flex max-w-[62ch] items-start gap-3">
                <input type="checkbox" className="mt-1 size-4 accent-[var(--accent)]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>
                  <span className="font-semibold">Everyone in this meeting has agreed to be recorded.</span>
                  <span className="block text-sm text-soft">Many places require this by law. VoiceFlow never starts a recording by itself, and records only your microphone, not the sound of a call.</span>
                </span>
              </label>
            </>
          )}
          {file ? (
            <div className="grid gap-2" role="status">
              <div className="flex items-center justify-between gap-4">
                <span className="truncate font-semibold">{file.progress > 0 ? `Transcribing ${file.name}` : `Reading ${file.name}`}</span>
                <Button onClick={() => void api.cancelFile()}>Cancel</Button>
              </div>
              <progress className="h-2 w-full accent-[var(--accent)]" value={file.progress || undefined} max={1} aria-label="Transcription progress" />
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <RecorderControls session={mine} onStart={record} disabled={!consent || (busy(session) && !active)} idleLabel="Record meeting" />
              {!active && (
                <Button className="min-h-11 rounded-full px-5" disabled={!consent} onClick={() => void upload()}>
                  <FileAudio size={17} /> Choose a file
                </Button>
              )}
            </div>
          )}
          <p className="border-t border-rule pt-4 text-sm text-soft">{speech_goes_to ? `The audio is sent to ${speech_goes_to} to be transcribed.` : "The audio is transcribed on this computer and is not sent anywhere."} Files can be up to 500 MB.</p>
        </section>
        {mine?.phase === "error" && <SessionError session={mine} />}
        {error && (
          <Notice tone="error" action={<FixButton error={error} />}>
            {error.message}
          </Notice>
        )}
      </div>
      {past.length > 0 && (
        <aside className="grid content-start gap-2 xl:pt-14">
          <h2 className="text-lg">Saved notes</h2>
          <ul className="grid gap-0.5">
            {past.slice(0, 12).map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  className="w-full rounded-lg px-3 py-2 text-left hover:bg-accent-wash"
                  onClick={() => {
                    useApp.setState({ openDocument: d.id });
                    go("documents");
                  }}
                >
                  <span className="block truncate font-semibold">{d.title}</span>
                  <span className="text-sm text-soft">{when(d.updated_at)}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}

function Result({ heard, notes, error, onBack }: { heard: Heard; notes: TransformOutput | null; error: AppError | null; onBack: () => void }) {
  const { has_ai } = useBoot();
  const go = useApp((s) => s.go);
  const initial = useMemo(() => ({ text: notes?.text ?? heard.text, subject: null, mode: notes ? "meeting_notes" : "raw", unsupported: notes?.unsupported ?? [] }), [heard, notes]);
  return (
    <Workbench
      original={heard.text}
      initial={initial}
      transcriptionId={heard.transcriptionId}
      segments={heard.segments}
      documentKind="meeting"
      header={
        <div className="grid gap-3">
          <div>
            <Button kind="plain" className="-ml-3" onClick={onBack}>
              <ArrowLeft size={16} /> Meetings
            </Button>
          </div>
          {error && (
            <Notice tone="error" action={<FixButton error={error} />}>
              The transcript is ready, but the notes could not be written. {error.message}
            </Notice>
          )}
          {!has_ai && <Notice action={<Button onClick={() => go("settings", "providers")}>Connect one</Button>}>This is the transcript. Notes need an AI provider.</Notice>}
        </div>
      }
    />
  );
}
