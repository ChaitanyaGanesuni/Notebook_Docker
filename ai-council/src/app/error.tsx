"use client";

import { Button } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="font-serif text-3xl">This page could not be shown</h1>
      <p className="mt-2 mb-6 text-soft">Your saved meetings are not affected.</p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
