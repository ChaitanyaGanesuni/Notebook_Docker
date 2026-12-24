export const copy = (text: string) =>
  navigator.clipboard?.writeText(text) ?? Promise.reject(new Error("This browser only allows copying on a secure (https) page. Select the text and copy it yourself."));

/** Offers text as a file. The name comes from the title, without characters that Windows refuses. */
export function download(title: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  a.download = `${title.replace(/[\\/:*?"<>|\s\u0000-\u001f]+/g, " ").trim().slice(0, 80) || "Untitled"}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
