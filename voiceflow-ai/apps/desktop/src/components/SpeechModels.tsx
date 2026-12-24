import { Button, cx } from "@voiceflow/ui";
import { Check, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api, on, toError, type SpeechModel } from "../api";
import { megabytes } from "../format";
import { attempt, useApp, useBoot } from "../store";

/** Downloads and chooses the on-device speech model. */
export function SpeechModels() {
  const { models, settings } = useBoot();
  const { patch, say } = useApp();
  const [progress, setProgress] = useState<{ id: string; done: number; total: number } | null>(null);
  const [error, setError] = useState<{ id: string; message: string } | null>(null);
  useEffect(() => on<{ id: string; done: number; total: number }>("model-progress", setProgress), []);

  const download = async (m: SpeechModel) => {
    setError(null);
    setProgress({ id: m.id, done: 0, total: m.bytes });
    try {
      await api.downloadModel(m.id);
      await patch({ local_model: m.id });
      say(`${m.label} is ready`);
    } catch (e) {
      const err = toError(e);
      if (err.code !== "cancelled") setError({ id: m.id, message: err.message });
    } finally {
      setProgress(null);
    }
  };

  return (
    <ul className="divide-y divide-rule rounded-xl border border-rule bg-raised">
      {models.map((m) => {
        const chosen = settings.local_model === m.id && m.installed;
        const loading = progress?.id === m.id;
        return (
          <li key={m.id} className="grid gap-2 px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="min-w-0 flex-1 basis-64">
                <span className={cx("font-semibold", chosen && "text-accent")}>{m.label}</span> <span className="text-sm text-soft tabular-nums">{megabytes(m.bytes)}</span>
                <p className="text-sm text-soft">{m.note}</p>
              </div>
              {loading ? (
                <Button onClick={() => void api.cancelDownload()}>Cancel</Button>
              ) : m.installed ? (
                <div className="flex items-center gap-1">
                  {chosen ? (
                    <span className="flex items-center gap-1.5 px-2 text-sm font-semibold text-accent">
                      <Check size={16} /> In use
                    </span>
                  ) : (
                    <>
                      <Button onClick={() => void patch({ local_model: m.id })}>Use</Button>
                      <Button kind="plain" aria-label={`Delete ${m.label}`} onClick={() => void attempt(() => api.deleteModel(m.id))}>
                        <Trash2 size={15} />
                      </Button>
                    </>
                  )}
                </div>
              ) : (
                <Button disabled={!!progress} onClick={() => void download(m)}>
                  Download
                </Button>
              )}
            </div>
            {loading && (
              <div className="flex items-center gap-3 text-sm tabular-nums">
                <progress className="h-2 flex-1 accent-[var(--accent)]" value={progress.done} max={progress.total} aria-label={`Downloading ${m.label}`} />
                {megabytes(progress.done)} of {megabytes(progress.total)}
              </div>
            )}
            {error?.id === m.id && (
              <p role="alert" className="text-sm text-voice">
                {error.message}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
