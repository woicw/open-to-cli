export type TerminalEntry =
  | { command: string }
  | { type: "applescript"; script: string };

export interface AgentEntry { command: string; commandWithFile?: string }

export interface Config {
  defaultTerminal: string;
  defaultAgent: string;
  passFile: boolean;
  terminals: Record<string, TerminalEntry>;
  agents: Record<string, AgentEntry>;
}
