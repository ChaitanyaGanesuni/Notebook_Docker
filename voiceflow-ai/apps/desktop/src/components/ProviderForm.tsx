import { Button, Field, Input, Select } from "@voiceflow/ui";
import { useId, useState } from "react";
import { api, toError } from "../api";
import { useApp, useBoot } from "../store";

const isLocal = (url: string) => /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])/.test(url);

/** Connects an OpenAI-compatible service. The key goes straight to the system credential store. */
export function ProviderForm({ kind, onSaved }: { kind: "stt" | "llm"; onSaved?: () => void }) {
  const boot = useBoot();
  const say = useApp((s) => s.say);
  const current = kind === "stt" ? boot.stt : boot.llm;
  const presets = boot.presets.filter((p) => p.id === "custom" || kind === "llm" || p.stt_model);
  const first = presets[0]!;
  const list = useId();
  const [preset, setPreset] = useState(current?.config.preset ?? first.id);
  const [url, setUrl] = useState(current?.config.base_url ?? first.base_url);
  const [model, setModel] = useState(current?.config.model ?? (kind === "stt" ? first.stt_model : first.llm_model));
  const [key, setKey] = useState("");
  const [models, setModels] = useState<string[]>([]);
  const [state, setState] = useState<"idle" | "testing" | "saving">("idle");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const keySaved = !!current?.has_key && current.config.base_url === url;
  const config = { preset, base_url: url, model };

  const choose = (id: string) => {
    const p = presets.find((x) => x.id === id)!;
    setPreset(id);
    setUrl(p.base_url);
    setModel(kind === "stt" ? p.stt_model : p.llm_model);
    setModels([]);
    setResult(null);
  };
  const test = async () => {
    setState("testing");
    setResult(null);
    try {
      const found = await api.testProvider(kind, config, key || null);
      setModels(found);
      const known = !found.length || !model || found.includes(model);
      setResult(known ? { ok: true, text: "It works. The service answered." } : { ok: false, text: `The service answered, but it doesn’t list a model called “${model}”.` });
    } catch (e) {
      setResult({ ok: false, text: toError(e).message });
    } finally {
      setState("idle");
    }
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("saving");
    setResult(null);
    try {
      await api.saveProvider(kind, config, key || null);
      setKey("");
      say("Provider saved");
      onSaved?.();
    } catch (err) {
      setResult({ ok: false, text: toError(err).message });
    } finally {
      setState("idle");
    }
  };

  return (
    <form onSubmit={(e) => void save(e)} className="grid max-w-xl gap-4">
      <Field label="Service">
        {(p) => (
          <Select {...p} value={preset} onChange={(e) => choose(e.target.value)}>
            {presets.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {preset === "custom" && (
        <Field label="Address" hint="The base URL, usually ending in /v1. It must use https unless it is on this computer.">
          {(p) => <Input {...p} type="url" value={url} placeholder="https://example.com/v1" onChange={(e) => setUrl(e.target.value)} />}
        </Field>
      )}
      <Field label={isLocal(url) ? "API key (if it needs one)" : "API key"} hint={keySaved ? "A key is saved. Leave this empty to keep it." : "Stored in your system’s credential store, never in a file or in this window."}>
        {(p) => <Input {...p} type="password" autoComplete="off" spellCheck={false} value={key} placeholder={keySaved ? "••••••••" : ""} onChange={(e) => setKey(e.target.value)} />}
      </Field>
      <Field label="Model">
        {(p) => (
          <>
            <Input {...p} value={model} list={list} spellCheck={false} onChange={(e) => setModel(e.target.value)} />
            <datalist id={list}>
              {models.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </>
        )}
      </Field>
      {result && (
        <p role={result.ok ? "status" : "alert"} className={result.ok ? "text-sm font-semibold text-accent" : "text-sm text-voice"}>
          {result.text}
        </p>
      )}
      <div className="flex gap-2">
        <Button kind="primary" type="submit" busy={state === "saving"} disabled={!url.trim() || !model.trim() || state !== "idle"}>
          Save
        </Button>
        <Button busy={state === "testing"} disabled={!url.trim() || state !== "idle"} onClick={() => void test()}>
          Test connection
        </Button>
      </div>
    </form>
  );
}
