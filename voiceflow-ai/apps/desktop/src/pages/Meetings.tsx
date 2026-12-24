import { Button, Notice, ProgressBar, Scene } from "@voiceflow/ui";
import { open } from "@tauri-apps/plugin-dialog";
import { ArrowLeft, FileAudio } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { PageHead } from "../App";
import { api, levels, on, toError, type AppError, type Doc, type Segment, type TransformOutput } from "../api";
import { FixButton, SessionError } from "../components/ErrorNotice";
import { PageCard } from "../components/PageCard";
import { RecorderControls, sceneMode } from "../components/Recorder";
import { Sheet } from "../components/Sheet";
import { Workbench, Writing } from "../components/Workbench";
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
        <Sheet>
          <div className="mx-auto w-full max-w-[44rem] pt-10" role="status">
            <p className="font-serif text-4xl tracking-[-0.02em]">Writing the notes</p>
            <div className="relative mt-8 h-72">
              <Writing lines={8} />
            </div>
          </div>
        </Sheet>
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
    <>
      <PageHead title="Meetings" />
      <section className="rise overflow-hidden rounded-3xl border border-rule shadow-sheet">
        <Scene source={levels} mode={sceneMode(mine)} horizon={0.62} origin={0.76} scale={0.66} ground={14} className="h-72" middle={<span className="sun !absolute z-[1] size-24 -translate-1/2 !transition-[top] !duration-1000" data-live={mine?.phase === "recording" ? "" : undefined} style={{ top: mine?.phase === "processing" ? "66%" : "36%", left: "76%" }} aria-hidden="true" />}>
          <p className="absolute top-9 left-9 z-[4] max-w-[17ch] font-serif text-[2.35rem] leading-[1.08] tracking-[-0.025em]">
            {active ? (mine?.phase === "processing" ? "Finding the words." : "Listening to the room.") : "Record the talk, keep the decisions."}
          </p>
        </Scene>
        <div className="paper grid gap-6 px-9 py-7">
          {!active && (
            <label className="flex max-w-[66ch] items-start gap-3.5">
              <input type="checkbox" className="tick" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>
                <span className="font-semibold">Everyone in this meeting has agreed to be recorded.</span>
                <span className="block text-sm text-soft">Many places require this by law. VoiceFlow never starts a recording by itself, and records only your microphone, not the sound of a call.</span>
              </span>
            </label>
          )}
          {file ? (
            <div className="grid gap-3" role="status">
              <div className="flex items-center justify-between gap-4">
                <span className="truncate font-semibold">{file.progress > 0 ? `Transcribing ${file.name}` : `Reading ${file.name}`}</span>
                <Button onClick={() => void api.cancelFile()}>Cancel</Button>
              </div>
              <ProgressBar value={file.progress || null} label="Transcription progress" />
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-4">
              <RecorderControls session={mine} onStart={record} disabled={!consent || (busy(session) && !active)} idleLabel="Record meeting" strip={false} />
              {!active && (
                <Button className="min-h-14 !px-6 !text-base" disabled={!consent} onClick={() => void upload()}>
                  <FileAudio size={19} /> Choose a file
                </Button>
              )}
            </div>
          )}
          <p className="text-sm text-soft">You get a transcript with times, then a summary, decisions, action items and open questions. {speech_goes_to ? `The audio is sent to ${speech_goes_to} to be transcribed.` : "The audio is transcribed on this computer and is not sent anywhere."} Files can be up to 500 MB.</p>
        </div>
      </section>
      <div className="grid gap-4 pt-5">
        {mine?.phase === "error" && <SessionError session={mine} />}
        {error && (
          <Notice tone="error" action={<FixButton error={error} />}>
            {error.message}
          </Notice>
        )}
      </div>
      {past.length > 0 && (
        <section className="pt-6">
          <h2 className="pb-5 text-3xl">Saved notes</h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(11.5rem,1fr))] gap-x-7 gap-y-9">
            {past.slice(0, 12).map((d, i) => (
              <PageCard
                key={d.id}
                doc={d}
                index={i}
                onOpen={() => {
                  useApp.setState({ openDocument: d.id });
                  go("documents");
                }}
              />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Result({ heard, notes, error, onBack }: { heard: Heard; notes: TransformOutput | null; error: AppError | null; onBack: () => void }) {
  const { has_ai } = useBoot();
  const go = useApp((s) => s.go);
  const initial = useMemo(() => ({ text: notes?.text ?? heard.text, subject: null, mode: notes ? "meeting_notes" : "raw", unsupported: notes?.unsupported ?? [] }), [heard, notes]);
  return (
    <Sheet>
    <Workbench
      fresh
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
    </Sheet>
  );
}
