"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, describeError } from "@/lib/client";
import { Button } from "./ui";

/** Opens the scripted sample meeting, which needs no key. */
export function SampleButton({ variant = "secondary" }: { variant?: "primary" | "secondary" | "quiet" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span>
      <Button
        variant={variant}
        busy={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            const { id } = await api<{ id: string }>("/api/demo", { method: "POST" });
            router.push(`/session/${id}`);
          } catch (e) {
            setError(describeError(e).message);
            setBusy(false);
          }
        }}
      >
        Watch a sample meeting
      </Button>
      {error && (
        <span role="alert" className="mt-2 block text-sm text-reject">
          {error}
        </span>
      )}
    </span>
  );
}
