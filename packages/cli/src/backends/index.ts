import type { TerminalEntry } from "../types.js";
import type { TerminalBackend, LaunchMode } from "./types.js";
import { ghosttyBackend } from "./ghostty.js";
import { kittyBackend } from "./kitty.js";
import { weztermBackend } from "./wezterm.js";
import { itermBackend } from "./iterm.js";
import { terminalAppBackend } from "./terminalApp.js";
import { ottyBackend } from "./otty.js";

export type { TerminalBackend, LaunchMode, LaunchContext } from "./types.js";

const BACKENDS: Record<string, TerminalBackend> = {
  ghostty: ghosttyBackend,
  kitty: kittyBackend,
  wezterm: weztermBackend,
  iterm: itermBackend,
  terminal: terminalAppBackend,
  otty: ottyBackend,
};

// Legacy command templates for CLI modes — used by the wizard so that accepting
// a full-path fallback can be persisted as a user override in config.terminals.
// Keyed by terminal key (window-mode key equals the backend id). Otty is fully
// CLI-driven, so each of its modes has a template; AppleScript-only modes are
// absent and fall through to the applescript stub below.
const LEGACY_CLI_TEMPLATES: Record<string, string> = {
  ghostty: "ghostty --working-directory={cwd} -e {agent_cmd}",
  kitty: "kitty --directory={cwd} {agent_cmd}",
  wezterm: "wezterm start --cwd {cwd} -- {agent_cmd}",
  otty: "otty open {cwd} --command {agent_cmd} && open -a Otty",
  "otty-tab": "(otty tab new --cwd {cwd} --command {agent_cmd} || otty open {cwd} --command {agent_cmd}) && open -a Otty",
  "otty-split": "(otty pane split --direction right --cwd {cwd} --command {agent_cmd} || otty open {cwd} --command {agent_cmd}) && open -a Otty",
};

export function resolveTerminal(
  key: string,
): { backend: TerminalBackend; mode: LaunchMode } | null {
  const dash = key.indexOf("-");
  const backendId = dash === -1 ? key : key.slice(0, dash);
  const backend = BACKENDS[backendId];
  if (!backend) return null;
  const mode: LaunchMode = dash === -1 ? "window" : (key.slice(dash + 1) as LaunchMode);
  if (!backend.modes.includes(mode)) return null;
  return { backend, mode };
}

export function knownTerminalKeys(): string[] {
  const keys: string[] = [];
  for (const b of Object.values(BACKENDS)) {
    for (const m of b.modes) {
      keys.push(m === "window" ? b.id : `${b.id}-${m}`);
    }
  }
  return keys;
}

// Present a backend key as a TerminalEntry for the wizard's resolver pipeline.
// CLI modes expose their legacy command template so fallback substitution still
// produces a valid user override. AppleScript modes expose an applescript stub
// so the resolver returns osascript as the binary.
export function legacyEntryFor(key: string): TerminalEntry | null {
  const resolved = resolveTerminal(key);
  if (!resolved) return null;
  const tpl = LEGACY_CLI_TEMPLATES[key];
  if (tpl) return { command: tpl };
  return { type: "applescript", script: "" };
}
