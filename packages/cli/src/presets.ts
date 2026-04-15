import type { Config } from "./types.js";

export const DEFAULT_CONFIG: Config = {
  defaultTerminal: "ghostty-tab",
  defaultAgent: "claude",
  passFile: true,
  terminals: {},
  agents: {
    claude: { command: "claude" },
    codex:  { command: "codex"  },
  },
};
