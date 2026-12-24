export type Theme = "paper" | "dark" | "system";

const prefersDark = () => window.matchMedia?.("(prefers-color-scheme: dark)");

/** Applies a theme, and follows the system while it is set to "system". Returns a cleanup function. */
export function applyTheme(theme: Theme): () => void {
  const query = prefersDark();
  const paint = () => {
    const dark = theme === "dark" || (theme === "system" && !!query?.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "paper";
  };
  paint();
  if (theme !== "system" || !query) return () => {};
  query.addEventListener("change", paint);
  return () => query.removeEventListener("change", paint);
}
