import type { TerminalBackend, LaunchMode, LaunchContext } from "./types.js";
import { shellEscapeValue } from "./types.js";

// Otty exposes a single control CLI (`otty`, resolving to the app bundle's
// otty-cli when not on PATH). Every launch mode is a plain CLI call — no
// AppleScript. Otty runs the `--command` value through `/bin/sh -c` (same as
// `otty -e`) with the full user PATH already in scope, so the agent command is
// passed as a single shell-escaped token and needs no login-shell wrapper.
//
// `tab`/`split` require a running Otty window (they exit non-zero with "No
// active window" otherwise), so both fall back to opening a new window — same
// graceful behaviour as ghostty's "new window if none exists".
//
// `tab new`/`pane split` focus the new tab/pane inside Otty but do not activate
// the app when invoked from a background process (editor, Raycast), so on
// success we bring Otty to the foreground with `open -a Otty`.
function ottyCommand(mode: LaunchMode, ctx: LaunchContext): string {
  const cwd = shellEscapeValue(ctx.cwd);
  const cmd = shellEscapeValue(ctx.cmd);
  const open = `otty open ${cwd} --command ${cmd}`;
  const activate = `open -a Otty`;
  if (mode === "tab") {
    return `(otty tab new --cwd ${cwd} --command ${cmd} || ${open}) && ${activate}`;
  }
  if (mode === "split") {
    return `(otty pane split --direction right --cwd ${cwd} --command ${cmd} || ${open}) && ${activate}`;
  }
  return `${open} && ${activate}`;
}

export const ottyBackend: TerminalBackend = {
  id: "otty",
  modes: ["window", "tab", "split"],
  render(mode, ctx) {
    return { kind: "shell", cmd: ottyCommand(mode, ctx) };
  },
};
