import { quote } from "shell-quote";
import type { Config, TerminalEntry } from "./types.js";
import { resolveTerminal } from "./backends/index.js";

export interface LaunchParams {
  terminal: string;
  agent: string;
  cwd: string;
  file: string | undefined;
  passFile: boolean;
}

export type RenderedCommand =
  | { kind: "shell"; cmd: string }
  | { kind: "applescript"; script: string };

function shellEscape(value: string): string {
  return quote([value]);
}

function applescriptEscape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function applyTemplate(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}

function isAppleScriptEntry(t: TerminalEntry): t is { type: "applescript"; script: string } {
  return (t as any).type === "applescript";
}

function renderAgentCmd(cfg: Config, p: LaunchParams): string {
  const agent = cfg.agents[p.agent];
  if (!agent) throw new Error(`Unknown agent "${p.agent}"`);
  const useFile = p.passFile && p.file && agent.commandWithFile;
  const tpl = useFile ? agent.commandWithFile! : agent.command;
  return applyTemplate(tpl, { file: p.file ? shellEscape(p.file) : "" }).trim();
}

function renderUserEntry(term: TerminalEntry, cwd: string, agentCmd: string): RenderedCommand {
  if (isAppleScriptEntry(term)) {
    const script = applyTemplate(term.script, {
      cwd: applescriptEscape(cwd),
      cwd_shell: applescriptEscape(shellEscape(cwd)),
      agent_cmd: applescriptEscape(agentCmd),
    });
    return { kind: "applescript", script };
  }
  const cmd = applyTemplate(term.command, {
    cwd: shellEscape(cwd),
    agent_cmd: agentCmd,
  });
  return { kind: "shell", cmd };
}

export function renderLaunch(cfg: Config, p: LaunchParams): RenderedCommand {
  const agentCmd = renderAgentCmd(cfg, p);

  const userEntry = cfg.terminals[p.terminal];
  if (userEntry) return renderUserEntry(userEntry, p.cwd, agentCmd);

  const resolved = resolveTerminal(p.terminal);
  if (resolved) {
    return resolved.backend.render(resolved.mode, { cwd: p.cwd, cmd: agentCmd });
  }

  throw new Error(`Unknown terminal "${p.terminal}"`);
}
