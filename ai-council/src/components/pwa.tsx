"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "./ui";

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
}

const DISMISSED = "ai-council-install-dismissed";

function watchConnection(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}

/** Registers the service worker, offers installation when the browser allows it and shows when the phone is offline. */
export function Pwa() {
  const online = useSyncExternalStore(watchConnection, () => navigator.onLine, () => true);
  const [install, setInstall] = useState<InstallPrompt | null>(null);

  useEffect(() => {
    // In development a cached page would hide code changes.
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const offer = (event: Event) => {
      event.preventDefault();
      if (!window.localStorage.getItem(DISMISSED)) setInstall(event as InstallPrompt);
    };
    const installed = () => setInstall(null);
    window.addEventListener("beforeinstallprompt", offer);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", offer);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  if (!online) {
    return (
      <p role="status" className="fixed inset-x-0 top-0 z-40 bg-gold px-4 py-1.5 text-center text-sm font-semibold text-[#1a1408]">
        You are offline. A meeting in progress carries on without you.
      </p>
    );
  }
  if (!install) return null;
  return (
    <div className="fixed inset-x-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-md items-center gap-2 rounded-card border border-line-strong bg-raised p-3 pl-4 sm:right-4 sm:bottom-4 sm:left-auto">
      <span className="flex-1 text-sm">Add AI Council to your home screen</span>
      <Button
        variant="quiet"
        className="px-3"
        onClick={() => {
          window.localStorage.setItem(DISMISSED, "1");
          setInstall(null);
        }}
      >
        No thanks
      </Button>
      <Button
        variant="primary"
        onClick={() => {
          void install.prompt();
          setInstall(null);
        }}
      >
        Install
      </Button>
    </div>
  );
}
