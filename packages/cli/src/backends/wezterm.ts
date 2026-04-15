import type { TerminalBackend } from "./types.js";
import { shellEscapeValue } from "./types.js";

export const weztermBackend: TerminalBackend = {
  id: "wezterm",
  modes: ["window"],
  render(_mode, ctx) {
    return {
      kind: "shell",
      cmd: `wezterm start --cwd ${shellEscapeValue(ctx.cwd)} -- ${ctx.cmd}`,
    };
  },
};
