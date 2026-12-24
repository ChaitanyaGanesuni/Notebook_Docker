import { save } from "@tauri-apps/plugin-dialog";
import { api } from "../api";
import { attempt, useApp } from "../store";

const safeName = (s: string) => s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Untitled";

export async function exportText(title: string, content: string) {
  await attempt(async () => {
    const path = await save({
      defaultPath: `${safeName(title)}.docx`,
      filters: [
        { name: "Word document", extensions: ["docx"] },
        { name: "Markdown", extensions: ["md"] },
        { name: "Plain text", extensions: ["txt"] },
      ],
    });
    if (!path) return;
    await api.exportDocument(path, title, content);
    useApp.getState().say("Exported");
  });
}
