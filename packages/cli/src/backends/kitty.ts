import type { TerminalBackend } from "./types.js";
import { shellEscapeValue } from "./types.js";

export const kittyBackend: TerminalBackend = {
  id: "kitty",
  modes: ["window"],
  render(_mode, ctx) {
    return {
      kind: "shell",
      cmd: `kitty --directory=${shellEscapeValue(ctx.cwd)} ${ctx.cmd}`,
    };
  },
};
