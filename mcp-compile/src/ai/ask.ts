import type { Dict } from "../types.ts";
import { launchCommand } from "../install.ts";
import { ClaudeError, type ClaudeOptions, runClaude } from "./claude.ts";

export interface AskEvent {
  /** `calling` comes before `tool`, while the arguments are still being written. `text` is the next few words Claude says. */
  type: "calling" | "tool" | "result" | "text" | "answer";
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
  const style = `Your answer is shown as plain text, without Markdown. Open with the answer itself: one sentence of at most 20 words, on its own line. Then, only where they add something, up to six lines written "- Label: value" with a value of a few words, and at most one short closing sentence.`;
  const blocked = "Tools that change data are blocked in this session. If the user asks for a change, look up what you can, then say briefly what you would have done.";
  const args = [
    "-p",
    "--output-format", "stream-json",
    "--verbose",
    "--include-partial-messages",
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
      if (event.type === "stream_event") {
        const { content_block: block, delta } = event.event;
        if (block?.type === "tool_use") onEvent({ type: "calling", id: block.id, name: String(block.name).replace("mcp__api__", "") });
        if (delta?.type === "text_delta") onEvent({ type: "text", text: delta.text });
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
