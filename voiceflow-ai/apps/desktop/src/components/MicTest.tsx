import { Button, Field, Notice, Scene, Select } from "@voiceflow/ui";
import { useCallback, useEffect, useState } from "react";
import { api, levels, toError, type AppError, type Microphone } from "../api";
import { useApp, useBoot } from "../store";

/** Chooses a microphone and shows its live level. The sound is measured and dropped. */
export function MicTest({ autoStart = false, onHeard, onListening }: { autoStart?: boolean; onHeard?: () => void; /** Set when the page shows the level itself. */ onListening?: (on: boolean) => void }) {
  const { settings } = useBoot();
  const patch = useApp((s) => s.patch);
  const [mics, setMics] = useState<Microphone[]>([]);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState(false);
  const [error, setError] = useState<AppError | null>(null);

  const start = useCallback(async (device: string | null) => {
    setError(null);
    setHeard(false);
    try {
      setMics(await api.microphones());
      await api.micTestStart(device);
      setListening(true);
    } catch (e) {
      setError(toError(e));
      setListening(false);
    }
  }, []);
  const stop = useCallback(async () => {
    setListening(false);
    await api.micTestStop();
  }, []);

  useEffect(() => {
    if (autoStart) void start(settings.microphone_id);
    else api.microphones().then(setMics, (e) => setError(toError(e)));
    return () => void api.micTestStop();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => onListening?.(listening), [listening, onListening]);

  // Several loud moments, so that one click of the desk does not count as speech.
  useEffect(() => {
    if (!listening || heard) return;
    let loud = 0;
    return levels.subscribe((l) => {
      if (l > 0.3 && ++loud > 6) {
        setHeard(true);
        onHeard?.();
      }
    });
  }, [listening, heard, onHeard]);

  const missing = settings.microphone_id && mics.length > 0 && !mics.some((m) => m.id === settings.microphone_id);
  return (
    <div className="grid max-w-xl gap-4">
      <Field label="Microphone" error={missing ? "The microphone you chose is not connected." : null}>
        {(p) => (
          <Select
            {...p}
            value={settings.microphone_id ?? ""}
            onChange={(e) => {
              const id = e.target.value || null;
              void patch({ microphone_id: id }).then(() => (listening ? start(id) : undefined));
            }}
          >
            <option value="">System default{mics.find((m) => m.is_default) ? ` (${mics.find((m) => m.is_default)!.name})` : ""}</option>
            {mics.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
            {missing && <option value={settings.microphone_id!}>Not connected</option>}
          </Select>
        )}
      </Field>
      {!onListening && <Scene source={levels} mode={listening ? "live" : "flat"} horizon={0.8} scale={0.5} className="h-32 rounded-2xl" />}
      <p className="text-lg" role="status">
        {!listening ? (error ? "" : "The microphone is off.") : heard ? <span className="font-semibold text-accent">We can hear you.</span> : "Say something. The hills should rise."}
      </p>
      {error && (
        <Notice tone="error" action={<Button onClick={() => void start(settings.microphone_id)}>Try again</Button>}>
          {error.message}
        </Notice>
      )}
      {!autoStart && (
        <Button className="justify-self-start" onClick={() => void (listening ? stop() : start(settings.microphone_id))}>
          {listening ? "Stop test" : "Test microphone"}
        </Button>
      )}
    </div>
  );
}
