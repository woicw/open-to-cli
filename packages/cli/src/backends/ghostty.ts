import type { TerminalBackend, LaunchMode, LaunchContext } from "./types.js";
import { applescriptEscape, shellEscapeValue } from "./types.js";

function shSingleQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function buildScript(mode: LaunchMode, ctx: LaunchContext): string {
  const cwd = applescriptEscape(ctx.cwd);
  // Ghostty invokes the `command` property via `bash -c "exec -l <command>"`.
  // Trampoline: parent sh ignores SIGINT (so Ctrl+C against the agent doesn't
  // kill the sh before it can drop into a shell); a subshell resets SIGINT to
  // default and runs the agent through the user's interactive login shell so
  // PATH additions from rc files (nvm, pnpm, brew shellenv, …) are sourced
  // before the agent binary is looked up; then the parent sh exec's into
  // another login+interactive shell so the user can keep working after the
  // agent exits. $SHELL is expanded by outer bash and passed as $0 to the
  // inner sh; $0 is escaped so bash doesn't expand it first.
  const quoted = shSingleQuote(ctx.cmd);
  const trampoline =
    `sh -c "trap '' INT; (trap - INT; \\"\\$0\\" -ilc ${quoted}); exec \\"\\$0\\" -il" "$SHELL"`;
  const cmd = applescriptEscape(trampoline);

  const header =
    `tell application "Ghostty"\n` +
    `  activate\n` +
    `  set cfg to new surface configuration\n` +
    `  set initial working directory of cfg to "${cwd}"\n` +
    `  set command of cfg to "${cmd}"\n`;

  let body: string;
  if (mode === "window") {
    body = `  new window with configuration cfg\n`;
  } else if (mode === "tab") {
    body =
      `  if (count of windows) = 0 then\n` +
      `    new window with configuration cfg\n` +
      `  else\n` +
      `    new tab in front window with configuration cfg\n` +
      `  end if\n`;
  } else {
    body =
      `  if (count of windows) = 0 then\n` +
      `    new window with configuration cfg\n` +
      `  else\n` +
      `    split focused terminal of selected tab of front window direction right with configuration cfg\n` +
      `  end if\n`;
  }

  return header + body + `end tell`;
}

// CLI fallback for `window` mode so users without the macOS AppleScript surface
// still get a launch path. `-e` is Ghostty's initial-command flag.
function cliWindow(ctx: LaunchContext): string {
  return `ghostty --working-directory=${shellEscapeValue(ctx.cwd)} -e ${ctx.cmd}`;
}

export const ghosttyBackend: TerminalBackend = {
  id: "ghostty",
  modes: ["window", "tab", "split"],
  render(mode, ctx) {
    if (mode === "window") {
      return { kind: "shell", cmd: cliWindow(ctx) };
    }
    return { kind: "applescript", script: buildScript(mode, ctx) };
  },
};
