import type { Dict } from "../types.ts";
import { launchCommand } from "../install.ts";
import { ClaudeError, type ClaudeOptions, runClaude } from "./claude.ts";

export interface AskEvent {
  type: "tool" | "result" | "answer";
  /** Pairs a result with its call; Claude often makes several at once. */
  id?: string;
  name?: string;
  input?: Dict;
  isError?: boolean;
  text?: string;
}

/**
 * Have Claude Code answer a question using only the compiled server, as a desktop client would.
 * Tools that change data aren't pre-approved unless `allowWrites`, so a stray question can't modify anything.
 */
export async function ask(
  dir: string,
  question: string,
  tools: Dict[],
  options: ClaudeOptions & { allowWrites?: boolean; env?: Record<string, string> },
  onEvent: (event: AskEvent) => void,
): Promise<void> {
  const allowed = tools.filter((tool) => options.allowWrites || tool.annotations?.readOnlyHint).map((tool) => `mcp__api__${tool.name}`);
  const config = { mcpServers: { api: { ...launchCommand(dir), env: options.env ?? {} } } };
  const style = "Your answer is shown as plain text: no Markdown, no tables. Keep it short.";
  const blocked = "Tools that change data are blocked in this session. If the user asks for a change, look up what you can, then say briefly what you would have done.";
  const args = [
    "-p",
    "--output-format", "stream-json",
    "--verbose",
    "--mcp-config", JSON.stringify(config),
    "--strict-mcp-config",
    "--setting-sources", "",
    "--no-session-persistence",
    "--tools", "",
    "--permission-mode", "dontAsk",
    "--append-system-prompt", options.allowWrites ? style : `${style} ${blocked}`,
    ...(allowed.length ? ["--allowed-tools", allowed.join(",")] : []),
    ...(options.model ? ["--model", options.model] : []),
  ];
  let failure: string | undefined;
  await runClaude(args, question, {
    timeoutMs: options.timeoutMs ?? 180_000,
    onLine: (line) => {
      let event: Dict;
      try {
        event = JSON.parse(line);
      } catch {
        return;
      }
      const blocks: Dict[] = Array.isArray(event.message?.content) ? event.message.content : [];
      for (const block of blocks) {
        if (block.type === "tool_use") onEvent({ type: "tool", id: block.id, name: String(block.name).replace("mcp__api__", ""), input: block.input });
        if (block.type === "tool_result") {
          const text = [block.content].flat().map((item: any) => (typeof item === "string" ? item : (item?.text ?? ""))).join("\n");
          const refused = block.is_error === true && text.startsWith("Permission to use ");
          onEvent({ type: "result", id: block.tool_use_id, isError: block.is_error === true, text: refused ? "Blocked: this tool can change data." : text });
        }
      }
      if (event.type === "result") {
        if (event.is_error) failure = String(event.result ?? event.subtype);
        else onEvent({ type: "answer", text: String(event.result ?? "") });
      }
    },
  });
  if (failure) throw new ClaudeError(failure);
}
