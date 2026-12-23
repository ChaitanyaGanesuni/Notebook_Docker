"use client";

import { memo } from "react";

const Word = memo(function Word({ text }: { text: string }) {
  return <span className="word">{text}</span>;
});

/** Text that is still arriving. Each word fades in once, when it is received. */
export function LiveWords({ text, writing }: { text: string; writing: boolean }) {
  const words = text.match(/\S+\s*/g) ?? [];
  return (
    <>
      {words.map((word, i) => (
        <Word key={i} text={word} />
      ))}
      {writing && <span className="caret" aria-hidden="true" />}
    </>
  );
}
