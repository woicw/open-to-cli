import type { TerminalBackend } from "./types.js";
import { applescriptEscape } from "./types.js";

// Terminal.app's `do script` is also prompt-aware; no race.
export const terminalAppBackend: TerminalBackend = {
  id: "terminal",
  modes: ["window"],
  render(_mode, ctx) {
    const inner = applescriptEscape(`cd ${shQuote(ctx.cwd)} && ${ctx.cmd}`);
    const script =
      `tell application "Terminal"\n` +
      `  activate\n` +
      `  do script "${inner}"\n` +
      `end tell`;
    return { kind: "applescript", script };
  },
};

function shQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}
