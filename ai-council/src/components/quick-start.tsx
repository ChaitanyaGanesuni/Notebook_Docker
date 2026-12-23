"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { readDraft, saveDraft } from "@/lib/draft";
import { Button } from "./ui";

/** The question box on the home screen. The details follow on the next page. */
export function QuickStart() {
  const router = useRouter();
  const [problem, setProblem] = useState("");
  return (
    <form
      className="mx-auto max-w-2xl"
      onSubmit={(e) => {
        e.preventDefault();
        if (problem.trim()) saveDraft({ ...readDraft(), problem });
        router.push("/new");
      }}
    >
      <label htmlFor="quick-problem" className="sr-only">
        What do you need to decide?
      </label>
      <textarea id="quick-problem" rows={3} maxLength={6000} value={problem} onChange={(e) => setProblem(e.target.value)} placeholder="I have ₹50,000 and 10 hours a week. Which online business should I start?" className="field text-lg" />
      <Button type="submit" variant="primary" className="mt-3 min-h-13 w-full text-lg sm:w-auto sm:px-8">
        Take it to the council
      </Button>
    </form>
  );
}
