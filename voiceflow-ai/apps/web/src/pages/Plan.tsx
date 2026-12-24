import { Button, PageHead, PlanDetails } from "@voiceflow/ui";
import { useState } from "react";
import { LoadError } from "../App";
import { api } from "../api";
import { attempt, useLoad } from "../store";

export function Plan() {
  const { data: u, error, reload } = useLoad(api.usage, []);
  const [busy, setBusy] = useState<string | null>(null);
  const buy = async (plan: string) => {
    setBusy(plan);
    const r = await attempt(() => api.checkout(plan));
    if (r) location.assign(r.url);
    else setBusy(null);
  };
  return (
    <>
      <PageHead title="Plan">Work on your own computer, or through your own provider, has no VoiceFlow limits on any plan.</PageHead>
      {error && <LoadError error={error} retry={() => void reload()} />}
      <div className="rise grid gap-7">
        {u && (
          <PlanDetails
            u={u}
            choose={(p) =>
              u.payments_available &&
              p.price && (
                <Button kind="primary" busy={busy === p.id} onClick={() => void buy(p.id)}>
                  Choose {p.name}
                </Button>
              )
            }
          />
        )}
      </div>
    </>
  );
}
