import { Button, Notice } from "@voiceflow/ui";
import { api, type AppError, type Session } from "../api";
import { attempt, useApp } from "../store";

/** Which settings section fixes an error, if one does. */
export function fixFor(code: string): { section: string; label: string } | null {
  switch (code) {
    case "no_microphone":
    case "microphone_missing":
    case "microphone_permission":
    case "no_speech":
      return { section: "microphone", label: "Check microphone" };
    case "unintelligible":
      return { section: "language", label: "Choose language" };
    case "provider_not_configured":
    case "invalid_api_key":
    case "model_missing":
    case "ai_required":
      return { section: "providers", label: "Open Providers" };
    case "quota_exceeded":
      return { section: "account", label: "See your plan" };
    default:
      return null;
  }
}

export function FixButton({ error }: { error: AppError }) {
  const go = useApp((s) => s.go);
  const fix = fixFor(error.code);
  return fix ? <Button onClick={() => go("settings", fix.section)}>{fix.label}</Button> : null;
}

/** Whether running the same audio on this computer could help. */
export function canUseDevice(session: Session, boot: { settings: { stt_source: string; local_model: string }; models: { id: string; installed: boolean }[] } | null) {
  return !!boot && session.can_retry && boot.settings.stt_source !== "local" && boot.models.some((m) => m.id === boot.settings.local_model && m.installed);
}

export function SessionError({ session }: { session: Session }) {
  const boot = useApp((s) => s.boot);
  if (!session.error) return null;
  return (
    <Notice
      tone="error"
      action={
        <div className="flex flex-wrap gap-2">
          {session.can_retry && <Button onClick={() => void attempt(() => api.retry())}>Try again</Button>}
          {canUseDevice(session, boot) && <Button onClick={() => void attempt(() => api.retry(true))}>Transcribe on this computer</Button>}
          <FixButton error={session.error} />
        </div>
      }
    >
      {session.error.message}
    </Notice>
  );
}
