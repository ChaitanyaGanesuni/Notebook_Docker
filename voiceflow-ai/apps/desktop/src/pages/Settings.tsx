import { Button, Dialog, Field, Input, Notice, SPRING, Scene, Segmented, Select, Switch, cx, turnTheme, type Theme } from "@voiceflow/ui";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { useState, type ReactNode } from "react";
import { api, toError, type Settings as S } from "../api";
import { MicTest } from "../components/MicTest";
import { ProviderForm } from "../components/ProviderForm";
import { ShortcutField } from "../components/ShortcutField";
import { SpeechModels } from "../components/SpeechModels";
import { attempt, useApp, useBoot } from "../store";
import { Plan } from "./Usage";

const SECTIONS = [
  { id: "general", label: "General", view: General },
  { id: "shortcut", label: "Shortcut and typing", view: Shortcut },
  { id: "microphone", label: "Microphone", view: MicrophoneSection },
  { id: "language", label: "Language and style", view: Language },
  { id: "providers", label: "Providers", view: Providers },
  { id: "privacy", label: "Privacy", view: Privacy },
  { id: "account", label: "Account", view: Account },
];

export function Settings() {
  const { settingsSection, go } = useApp();
  const { version } = useBoot();
  const section = SECTIONS.find((s) => s.id === settingsSection) ?? SECTIONS[0]!;
  return (
    <div className="grid gap-x-14 gap-y-6 md:grid-cols-[13rem_minmax(0,1fr)]">
      <div className="rise md:sticky md:top-24 md:self-start">
        <h1 className="mb-6 text-5xl tracking-[-0.025em]">Settings</h1>
        <nav aria-label="Settings" className="-ml-4 grid">
          {SECTIONS.map((s) => (
            <button key={s.id} type="button" aria-current={s === section ? "true" : undefined} onClick={() => go("settings", s.id)} className={cx("relative rounded-full px-4 py-2 text-left font-semibold transition-colors duration-200", s === section ? "text-ink" : "text-soft hover:text-ink")}>
              {s === section && <motion.span layoutId="settings-section" transition={SPRING} className="absolute inset-0 rounded-full bg-sheet shadow-sheet" />}
              <span className="relative">{s.label}</span>
            </button>
          ))}
        </nav>
        <p className="mt-5 text-sm text-soft">Version {version}</p>
      </div>
      <div key={section.id} className="grid max-w-3xl content-start gap-9 md:pt-3">
        <section.view />
      </div>
    </div>
  );
}

function Group({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section className="rise grid gap-5 border-b border-rule pb-9 last:border-0">
      <div>
        <h2 className="text-[1.7rem]">{title}</h2>
        {hint && <p className="mt-1.5 max-w-[62ch] text-soft">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

const THEMES: { id: Theme; label: string }[] = [
  { id: "paper", label: "Warm Paper" },
  { id: "dark", label: "Modern Dark" },
  { id: "system", label: "Match system" },
];

/** Each theme shown as itself. */
function ThemePicker({ value, onChange }: { value: Theme; onChange: (t: Theme, at: { x: number; y: number }) => void }) {
  const view = (dark: boolean) => (
    <Scene
      mode="idle"
      horizon={0.6}
      scale={0.34}
      className={cx("size-full", dark ? "theme-dark" : "theme-paper")}
      middle={<span className="sun !absolute top-[26%] left-[62%] z-[1] size-9" aria-hidden="true" />}
    />
  );
  return (
    <div role="radiogroup" aria-label="Theme" className="grid gap-4 sm:grid-cols-3">
      {THEMES.map((t) => (
        <button key={t.id} type="button" role="radio" aria-checked={value === t.id} aria-label={t.label} onClick={(e) => onChange(t.id, { x: e.clientX, y: e.clientY })} className="group grid gap-2.5 rounded-2xl text-left">
          <span className={cx("relative block h-32 overflow-hidden rounded-2xl ring-2 transition duration-300 ease-out group-hover:-translate-y-1", value === t.id ? "shadow-lift ring-accent" : "ring-rule")}>
            {t.id === "system" ? (
              <>
                {view(false)}
                <span className="absolute inset-0 [clip-path:polygon(56%_0,100%_0,100%_100%,44%_100%)]">{view(true)}</span>
              </>
            ) : (
              view(t.id === "dark")
            )}
          </span>
          <span className="flex items-center gap-2 px-1 font-semibold">
            {t.label}
            {value === t.id && <Check size={16} className="text-accent" aria-hidden="true" />}
          </span>
        </button>
      ))}
    </div>
  );
}

/** One radio choice with an explanation. */
function Option<T extends string>({ name, value, current, label, hint, disabled, onChange }: { name: string; value: T; current: T; label: string; hint: ReactNode; disabled?: boolean; onChange: (v: T) => void }) {
  return (
    <label className={cx("flex items-start gap-3.5 rounded-2xl p-4 ring-1 transition duration-200 ring-inset", value === current ? "bg-sheet shadow-sheet ring-accent/50" : "ring-rule enabled:hover:ring-control", disabled && "opacity-60")}>
      <input type="radio" name={name} className="tick" checked={value === current} disabled={disabled} onChange={() => onChange(value)} />
      <span>
        <span className="font-semibold">{label}</span>
        <span className="block max-w-[58ch] text-sm text-soft">{hint}</span>
      </span>
    </label>
  );
}

const useSettings = () => {
  const { settings } = useBoot();
  const patch = useApp((s) => s.patch);
  return { s: settings, patch: (p: Partial<S>) => void patch(p) };
};

/** Saves a number when the field is left, so half-typed values are never stored. */
function NumberField({ label, hint, value, min, max, onSave }: { label: string; hint?: string; value: number; min: number; max: number; onSave: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  const n = Number(text);
  const ok = Number.isInteger(n) && n >= min && n <= max;
  return (
    <Field label={label} hint={hint} error={ok ? null : `Enter a whole number from ${min} to ${max}.`}>
      {(p) => <Input {...p} inputMode="numeric" className="!w-32" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => ok && n !== value && onSave(n)} />}
    </Field>
  );
}

function General() {
  const { s, patch } = useSettings();
  const { os } = useBoot();
  return (
    <>
      <Group title="Appearance">
        <ThemePicker
          value={s.theme}
          onChange={(theme, at) => {
            turnTheme(theme, at, () => {
              const boot = useApp.getState().boot!;
              useApp.setState({ boot: { ...boot, settings: { ...boot.settings, theme } } });
            });
            patch({ theme });
          }}
        />
        <Switch label="Keep the widget on screen" hint="It always appears while you dictate. Turn this on to keep it there in between, so you can start with a click." checked={s.widget_at_rest} onChange={(widget_at_rest) => patch({ widget_at_rest })} />
      </Group>
      <Group title="Starting up">
        <Switch label={os === "windows" ? "Start with Windows" : "Start when I log in"} hint="Runs quietly in the tray so the shortcut is always ready." checked={s.launch_at_login} onChange={(launch_at_login) => patch({ launch_at_login })} />
      </Group>
      <Group title="Time saved" hint="Used only for the estimate on the Usage page.">
        <NumberField label="Your typing speed" hint="Words a minute. 40 is a common average." value={s.typing_wpm} min={10} max={200} onSave={(typing_wpm) => patch({ typing_wpm })} />
      </Group>
    </>
  );
}

function Shortcut() {
  const { s, patch } = useSettings();
  const { can_insert } = useBoot();
  return (
    <>
      <Group title="Dictation shortcut" hint="Works in every app. Press it once to start and again to stop. Escape discards the recording.">
        <ShortcutField />
      </Group>
      <Group title="When the text is ready">
        {!can_insert && <Notice tone="error">Inserting into other apps is not available on this system. Text is copied instead.</Notice>}
        <div className="grid gap-3">
          <Option name="insert" value="preview" current={s.insert_mode} label="Show it first" hint="You read it in the widget, then press Insert." onChange={(insert_mode) => patch({ insert_mode })} />
          <Option name="insert" value="auto" current={s.insert_mode} label="Insert it straight away" hint="It goes into the window you started from. If that window has closed, or the text needs checking, it waits in the widget." onChange={(insert_mode) => patch({ insert_mode })} />
        </div>
      </Group>
      <Group title="How it is inserted">
        <div className="grid gap-3">
          <Option name="method" value="paste" current={s.insert_method} label="Paste" hint="Fast, and works in most apps." onChange={(insert_method) => patch({ insert_method })} />
          <Option name="method" value="type" current={s.insert_method} label="Type it" hint="Sends each character as a key press. Slower. Use it where pasting is blocked." onChange={(insert_method) => patch({ insert_method })} />
          <Option name="method" value="copy" current={s.insert_method} label="Only copy it" hint="Nothing is inserted. You paste it yourself." onChange={(insert_method) => patch({ insert_method })} />
        </div>
        <Switch label="Put my clipboard back afterwards" hint="Pasting uses the clipboard for a moment. This restores the text, picture or files you had copied." checked={s.restore_clipboard} disabled={s.insert_method !== "paste"} onChange={(restore_clipboard) => patch({ restore_clipboard })} />
      </Group>
    </>
  );
}

function MicrophoneSection() {
  const { s, patch } = useSettings();
  return (
    <>
      <Group title="Microphone" hint="VoiceFlow uses the microphone only while you dictate or test it.">
        <MicTest />
      </Group>
      <Group title="Recording limit">
        <NumberField label="Longest dictation, in minutes" hint="Recording stops by itself after this. Meetings can run for three hours." value={s.max_recording_minutes} min={1} max={180} onSave={(max_recording_minutes) => patch({ max_recording_minutes })} />
      </Group>
    </>
  );
}

function Language() {
  const { s, patch } = useSettings();
  const { catalog, has_ai } = useBoot();
  return (
    <>
      <Group title="What you speak">
        <Field label="Language" hint="Choosing one is more accurate than detecting it, above all for Telugu and for short dictations. For Hinglish, choose Hindi or English and see which spelling you prefer.">
          {(p) => (
            <Select {...p} className="!w-64" value={s.input_language} onChange={(e) => patch({ input_language: e.target.value })}>
              <option value="auto">Detect it each time</option>
              {catalog.languages.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label} {l.native !== l.label && `(${l.native})`}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </Group>
      <Group title="Writing style" hint={has_ai ? "Used for every dictation. You can change these for one piece of text on its own page." : "These need an AI provider."}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tone">{(p) => <Select {...p} disabled={!has_ai} value={s.tone} onChange={(e) => patch({ tone: e.target.value })}>{catalog.tones.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select>}</Field>
          <Field label="Length">{(p) => <Select {...p} disabled={!has_ai} value={s.length} onChange={(e) => patch({ length: e.target.value })}>{catalog.lengths.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select>}</Field>
        </div>
        <CustomInstructions />
      </Group>
    </>
  );
}

function CustomInstructions() {
  const { s, patch } = useSettings();
  const [text, setText] = useState(s.custom_instructions);
  return (
    <Field label="Custom instructions" hint="Fill this in to add “Custom instructions” to the list of forms on the Dictate page.">
      {(p) => <textarea {...p} rows={4} maxLength={4000} className="w-full rounded-xl border border-control/45 bg-raised px-3.5 py-2.5" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => text !== s.custom_instructions && patch({ custom_instructions: text, ...(s.mode === "custom" && !text.trim() ? { mode: "clean" } : {}) })} />}
    </Field>
  );
}

function Providers() {
  const { s, patch } = useSettings();
  const { stt, llm, cloud_email, has_ai } = useBoot();
  const { go } = useApp();
  const [stt_open, setSttOpen] = useState(s.stt_source === "api");
  const [llm_open, setLlmOpen] = useState(s.llm_source === "api");
  const cloudHint = cloud_email ? `Signed in as ${cloud_email}.` : "Sign in under Account first.";
  return (
    <>
      <Group title="Transcription" hint="Turns your voice into text.">
        <div className="grid gap-3">
          <Option name="stt" value="local" current={s.stt_source} label="On this computer" hint="Private and free, and works offline. Needs a speech model, below." onChange={() => (setSttOpen(false), patch({ stt_source: "local" }))} />
          <Option name="stt" value="api" current={stt_open ? "api" : s.stt_source} label={stt && s.stt_source === "api" ? `Your own service: ${stt.label}` : "Your own service"} hint="Your recordings are sent to the service you choose. The best choice for Telugu and for slower computers." onChange={() => (setSttOpen(true), stt && patch({ stt_source: "api" }))} />
          <Option name="stt" value="cloud" current={stt_open ? "api" : s.stt_source} label="VoiceFlow Cloud" hint={`Your recordings are sent to the VoiceFlow server and are not kept there. ${cloudHint}`} disabled={!cloud_email} onChange={() => (setSttOpen(false), patch({ stt_source: "cloud" }))} />
        </div>
        {stt_open ? <Connected kind="stt" label={stt?.label} /> : s.stt_source === "local" && <SpeechModels />}
      </Group>
      <Group title="AI rewriting" hint="Turns what you said into emails, notes, tickets and more.">
        <div className="grid gap-3">
          <Option name="llm" value="none" current={llm_open ? "api" : s.llm_source} label="Off" hint="VoiceFlow removes filler words and tidies the text by itself, on this computer." onChange={() => (setLlmOpen(false), patch({ llm_source: "none" }))} />
          <Option name="llm" value="api" current={llm_open ? "api" : s.llm_source} label={llm && s.llm_source === "api" ? `Your own service: ${llm.label}` : "Your own service"} hint="Your text is sent to the service you choose. Ollama and LM Studio run on this computer, so nothing leaves it." onChange={() => (setLlmOpen(true), llm && patch({ llm_source: "api" }))} />
          <Option name="llm" value="cloud" current={llm_open ? "api" : s.llm_source} label="VoiceFlow Cloud" hint={`Your text is sent to the VoiceFlow server. ${cloudHint}`} disabled={!cloud_email} onChange={() => (setLlmOpen(false), patch({ llm_source: "cloud" }))} />
        </div>
        {llm_open && <Connected kind="llm" label={llm?.label} />}
        {has_ai && s.llm_source !== "none" && s.mode === "clean" && <p className="text-sm text-soft">Dictations are cleaned up by AI. Choose another form on the <button type="button" className="font-semibold text-ink underline underline-offset-4" onClick={() => go("dictate")}>Dictate</button> page.</p>}
      </Group>
    </>
  );
}

function Connected({ kind, label }: { kind: "stt" | "llm"; label?: string }) {
  const say = useApp((s) => s.say);
  return (
    <div className="rise grid gap-4 rounded-2xl border border-rule bg-sheet p-6">
      <ProviderForm kind={kind} />
      {label && (
        <Button kind="plain" className="-ml-3 justify-self-start text-voice" onClick={() => void attempt(async () => { await api.removeProvider(kind); say("Removed the service and its key"); })}>
          Remove {label} and its key
        </Button>
      )}
    </div>
  );
}

const DAYS = [
  { v: 0, label: "Until I delete it" },
  { v: 7, label: "7 days" },
  { v: 30, label: "30 days" },
  { v: 90, label: "90 days" },
  { v: 365, label: "1 year" },
];

function Privacy() {
  const { s, patch } = useSettings();
  const { speech_goes_to, sends_text_away, llm } = useBoot();
  const say = useApp((x) => x.say);
  const [erasing, setErasing] = useState(false);
  const [typed, setTyped] = useState("");
  const close = () => (setErasing(false), setTyped(""));
  return (
    <>
      <Group title="Where your words go">
        <ul className="grid gap-1.5">
          <li>{speech_goes_to ? <>Recordings are sent to <strong className="font-semibold">{speech_goes_to}</strong>.</> : "Recordings are transcribed on this computer."}</li>
          <li>{sends_text_away ? <>Text is sent to <strong className="font-semibold">{s.llm_source === "cloud" ? "VoiceFlow Cloud" : llm?.label}</strong> for rewriting.</> : "Text is not sent anywhere for rewriting."}</li>
          <li>{s.sync_enabled ? `Documents, templates and your dictionary sync with your account${s.sync_transcripts ? ", and so does your history" : ""}.` : "Nothing is synced."}</li>
        </ul>
        <p className="text-sm text-soft">VoiceFlow records only after you press the shortcut or a record button, and shows that it is recording.</p>
      </Group>
      <Group title="What is kept on this computer">
        <Switch label="Save a history of dictations" checked={s.save_history} onChange={(save_history) => patch({ save_history })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Keep history for">
            {(p) => <Select {...p} disabled={!s.save_history} value={s.keep_history_days} onChange={(e) => patch({ keep_history_days: Number(e.target.value) })}>{DAYS.map((d) => <option key={d.v} value={d.v}>{d.label}</option>)}</Select>}
          </Field>
          <Field label="Keep the audio for">
            {(p) => <Select {...p} disabled={!s.save_history} value={s.keep_audio_days} onChange={(e) => patch({ keep_audio_days: Number(e.target.value) })}>{[{ v: 0, label: "Don’t keep it" }, ...DAYS.slice(1)].map((d) => <option key={d.v} value={d.v}>{d.label}</option>)}</Select>}
          </Field>
        </div>
      </Group>
      <Group title="Delete everything" hint="Removes your history, recordings, documents, templates, dictionary and usage numbers from this computer. Your settings stay.">
        <Button kind="danger" className="justify-self-start" onClick={() => setErasing(true)}>Delete my data</Button>
      </Group>
      <Dialog open={erasing} title="Delete all your data?" onClose={close}
        footer={<><Button onClick={close}>Keep my data</Button><Button kind="danger" disabled={typed.trim().toLowerCase() !== "delete"} onClick={() => void attempt(async () => { await api.eraseEverything(); close(); say("Your data was deleted"); })}>Delete my data</Button></>}>
        <p>You can’t undo this.{s.sync_enabled && " Synced copies are removed from your account at the next sync."} Export your history first if you want to keep it.</p>
        <Field label="Type “delete” to confirm">{(p) => <Input {...p} value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />}</Field>
      </Dialog>
    </>
  );
}

function Account() {
  const { cloud_email } = useBoot();
  return cloud_email ? <SignedIn email={cloud_email} /> : <SignIn />;
}

function SignIn() {
  const { settings } = useBoot();
  const say = useApp((s) => s.say);
  const [register, setRegister] = useState(false);
  const [url, setUrl] = useState(settings.cloud_url);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.signIn(url, email, password, register);
      say(`Signed in as ${email.trim()}`);
    } catch (err) {
      setError(toError(err).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Group title="VoiceFlow Cloud" hint="Optional. An account syncs documents, templates and your dictionary between computers, and can transcribe and rewrite for you. Without one, everything works on this computer.">
      <Segmented label="Account" value={register ? "new" : "existing"} onChange={(v) => setRegister(v === "new")} options={[{ id: "existing", label: "Sign in" }, { id: "new", label: "Create account" }]} />
      <form className="grid max-w-md gap-4" onSubmit={(e) => void submit(e)}>
        <Field label="Server address" hint="From whoever runs your VoiceFlow server.">{(p) => <Input {...p} type="url" required value={url} placeholder="https://voiceflow.example.com" onChange={(e) => setUrl(e.target.value)} />}</Field>
        <Field label="Email">{(p) => <Input {...p} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        <Field label="Password" hint={register ? "At least 10 characters." : undefined} error={error}>{(p) => <Input {...p} type="password" required minLength={register ? 10 : undefined} autoComplete={register ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        <Button kind="primary" type="submit" busy={busy} className="justify-self-start">{register ? "Create account" : "Sign in"}</Button>
      </form>
    </Group>
  );
}

function SignedIn({ email }: { email: string }) {
  const { s, patch } = useSettings();
  const say = useApp((x) => x.say);
  const [syncing, setSyncing] = useState(false);
  const sync = async () => {
    setSyncing(true);
    const n = await attempt(api.sync);
    setSyncing(false);
    if (n !== undefined) say(n ? `Synced. ${n} ${n === 1 ? "item" : "items"} updated here.` : "Everything is up to date");
  };
  return (
    <>
      <Group title="VoiceFlow Cloud">
        <p>Signed in as <strong className="font-semibold">{email}</strong>, at {s.cloud_url}.</p>
        <Button className="justify-self-start" onClick={() => void attempt(async () => { await api.signOut(); say("Signed out"); })}>Sign out</Button>
      </Group>
      <Group title="Sync" hint="If the same item was changed on two computers, the newer change is kept.">
        <Switch label="Sync documents, templates and dictionary" checked={s.sync_enabled} onChange={(sync_enabled) => patch({ sync_enabled })} />
        <Switch label="Sync my dictation history too" hint="Uploads the text of your dictations. Audio is never synced." checked={s.sync_transcripts} disabled={!s.sync_enabled} onChange={(sync_transcripts) => patch({ sync_transcripts })} />
        <Button className="justify-self-start" disabled={!s.sync_enabled} busy={syncing} onClick={() => void sync()}>Sync now</Button>
      </Group>
      <Plan />
    </>
  );
}
