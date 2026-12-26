import { spawn } from "cross-spawn";

/** Open a URL in the default browser. Best effort: the URL is always printed as well. */
export function openBrowser(url: string): void {
  if (process.env.BROWSER === "none") return;
  if (process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return;
  const [command, args] =
    process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["rundll32", ["url.dll,FileProtocolHandler", url]] : ["xdg-open", [url]];
  spawn(command as string, args as string[], { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}
