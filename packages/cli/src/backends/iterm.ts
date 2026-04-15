import type { TerminalBackend } from "./types.js";
import { applescriptEscape } from "./types.js";

// iTerm AppleScript `do script` blocks until the shell prompt is ready, so no
// input-text race. Both window and tab modes are supported.
export const itermBackend: TerminalBackend = {
  id: "iterm",
  modes: ["window", "tab"],
  render(mode, ctx) {
    const inner = applescriptEscape(`cd ${shQuote(ctx.cwd)} && ${ctx.cmd}`);
    const script =
      mode === "tab"
        ? `tell application "iTerm"\n` +
          `  activate\n` +
          `  if (count of windows) = 0 then\n` +
          `    create window with default profile command "${inner}"\n` +
          `  else\n` +
          `    tell current window to create tab with default profile command "${inner}"\n` +
          `  end if\n` +
          `end tell`
        : `tell application "iTerm"\n` +
          `  activate\n` +
          `  create window with default profile command "${inner}"\n` +
          `end tell`;
    return { kind: "applescript", script };
  },
};

function shQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}
