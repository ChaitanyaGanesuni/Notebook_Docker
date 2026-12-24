import { Button, Mark, Notice, SPRING, ThemeButton, Toasts, VoiceMark, applyTheme, cx } from "@voiceflow/ui";
import { MotionConfig } from "framer-motion";
import { useEffect, type ComponentType, type ReactNode } from "react";
import { Account } from "./pages/Account";
import { Documents } from "./pages/Documents";
import { History } from "./pages/History";
import { Plan } from "./pages/Plan";
import { SignIn } from "./pages/SignIn";
import { Team } from "./pages/Team";
import { setTheme, start, useApp, type Page } from "./store";

const VIEWS: Record<Page, { label: string; view: ComponentType }> = {
  documents: { label: "Documents", view: Documents },
  history: { label: "History", view: History },
  team: { label: "Team", view: Team },
  plan: { label: "Plan", view: Plan },
  account: { label: "Account", view: Account },
};

export function App() {
  const { me, unreachable, page, theme, toast } = useApp();
  useEffect(() => void start(), []);
  useEffect(() => applyTheme(theme), [theme]);

  let body: ReactNode;
  if (unreachable) {
    body = (
      <main className="grid h-full place-items-center p-6">
        <div className="rise grid max-w-[46ch] justify-items-start gap-4" role="alert">
          <h1 className="text-3xl">We couldn’t open your account</h1>
          <p>{unreachable}</p>
          <Button kind="primary" onClick={() => void start()}>
            Try again
          </Button>
        </div>
      </main>
    );
  } else if (me === undefined) {
    body = (
      <main className="grid h-full place-items-center" aria-busy="true">
        <Mark size={52} className="animate-pulse text-accent" />
        <span className="sr-only">Opening VoiceFlow Cloud</span>
      </main>
    );
  } else if (me === null) {
    body = <SignIn />;
  } else {
    const View = VIEWS[page].view;
    body = (
      <div className="relative h-full">
        <main key={page} className="h-full overflow-y-auto">
          <div className="mx-auto flex min-h-full max-w-6xl flex-col px-5 pt-24 pb-28 sm:px-8 md:pb-10">
            <View />
          </div>
        </main>
        <Bar page={page} />
      </div>
    );
  }
  return (
    <MotionConfig reducedMotion="user" transition={SPRING}>
      {body}
      <Toasts toast={toast} onClear={() => useApp.setState({ toast: null })} />
    </MotionConfig>
  );
}

function Bar({ page }: { page: Page }) {
  const theme = useApp((s) => s.theme);
  return (
    <header className="absolute inset-x-0 top-0 z-20 flex h-16 items-center gap-1 bg-linear-to-b from-desk from-70% to-transparent px-5">
      <div className="mr-3 flex items-center gap-2">
        <Mark size={30} className="text-accent" />
        <span className="font-serif text-xl font-semibold tracking-[-0.02em]">VoiceFlow</span>
      </div>
      {/* On a phone the pages are at the bottom, where a thumb can reach them. */}
      <nav aria-label="Main" className="flex items-center max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:justify-around max-md:border-t max-md:border-rule max-md:bg-sheet max-md:pb-1">
        {(Object.keys(VIEWS) as Page[]).map((id) => (
          <a key={id} href={`#/${id}`} aria-current={page === id ? "page" : undefined} className={cx("relative inline-flex h-10 items-center rounded-full px-3 text-[0.94rem] font-semibold transition-colors duration-200 max-md:h-14", page === id ? "text-ink" : "text-ink/65 hover:text-ink")}>
            {VIEWS[id].label}
            {page === id && <VoiceMark />}
          </a>
        ))}
      </nav>
      <div className="ml-auto">
        <ThemeButton theme={theme} onTheme={setTheme} />
      </div>
    </header>
  );
}

export function LoadError({ error, retry }: { error: string; retry: () => void }) {
  return (
    <Notice tone="error" action={<Button onClick={retry}>Try again</Button>}>
      {error}
    </Notice>
  );
}
