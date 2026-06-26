import { describe, it, expect } from "vitest";
import { renderLaunch } from "./render.js";
import { DEFAULT_CONFIG } from "./presets.js";
import type { Config } from "./types.js";

describe("renderLaunch (shell mode)", () => {
  it("renders ghostty + claude without file", () => {
    const r = renderLaunch(DEFAULT_CONFIG, {
      terminal: "ghostty", agent: "claude", cwd: "/tmp/my proj", file: undefined, passFile: true,
    });
    expect(r).toEqual({ kind: "shell", cmd: `ghostty --working-directory='/tmp/my proj' -e claude` });
  });

  it("ignores file when agent has no commandWithFile", () => {
    const r = renderLaunch(DEFAULT_CONFIG, {
      terminal: "ghostty", agent: "claude", cwd: "/p", file: "/p/a b.ts", passFile: true,
    });
    expect(r).toEqual({ kind: "shell", cmd: `ghostty --working-directory=/p -e claude` });
  });

  it("uses commandWithFile when agent defines it", () => {
    const cfg: Config = {
      ...DEFAULT_CONFIG,
      agents: { ...DEFAULT_CONFIG.agents, claude: { command: "claude", commandWithFile: "claude {file}" } },
    };
    const r = renderLaunch(cfg, {
      terminal: "ghostty", agent: "claude", cwd: "/p", file: "/p/a b.ts", passFile: true,
    });
    expect(r).toEqual({ kind: "shell", cmd: `ghostty --working-directory=/p -e claude '/p/a b.ts'` });
  });

  it("falls back to command when passFile=false", () => {
    const r = renderLaunch(DEFAULT_CONFIG, {
      terminal: "ghostty", agent: "claude", cwd: "/p", file: "/p/x.ts", passFile: false,
    });
    expect(r).toEqual({ kind: "shell", cmd: `ghostty --working-directory=/p -e claude` });
  });

  it("throws on unknown terminal", () => {
    expect(() => renderLaunch(DEFAULT_CONFIG, {
      terminal: "nope", agent: "claude", cwd: "/p", file: undefined, passFile: true,
    })).toThrow(/terminal/i);
  });

  it("throws on unknown agent", () => {
    expect(() => renderLaunch(DEFAULT_CONFIG, {
      terminal: "ghostty", agent: "nope", cwd: "/p", file: undefined, passFile: true,
    })).toThrow(/agent/i);
  });

  it("renders kitty via native flag", () => {
    const r = renderLaunch(DEFAULT_CONFIG, {
      terminal: "kitty", agent: "claude", cwd: "/p x", file: undefined, passFile: true,
    });
    expect(r).toEqual({ kind: "shell", cmd: `kitty --directory='/p x' claude` });
  });

  it("renders wezterm via native flag", () => {
    const r = renderLaunch(DEFAULT_CONFIG, {
      terminal: "wezterm", agent: "claude", cwd: "/p", file: undefined, passFile: true,
    });
    expect(r).toEqual({ kind: "shell", cmd: `wezterm start --cwd /p -- claude` });
  });

  it("renders otty window via control CLI, agent cmd as one --command token, then activates", () => {
    const r = renderLaunch(DEFAULT_CONFIG, {
      terminal: "otty", agent: "claude", cwd: "/p x", file: undefined, passFile: true,
    });
    expect(r).toEqual({ kind: "shell", cmd: `otty open '/p x' --command claude && open -a Otty` });
  });

  it("renders otty-tab via control CLI, falling back to a new window, then activates", () => {
    const r = renderLaunch(DEFAULT_CONFIG, {
      terminal: "otty-tab", agent: "claude", cwd: "/p", file: undefined, passFile: true,
    });
    expect(r).toEqual({ kind: "shell", cmd: `(otty tab new --cwd /p --command claude || otty open /p --command claude) && open -a Otty` });
  });

  it("renders otty-split to the right, falling back to a new window, then activates", () => {
    const r = renderLaunch(DEFAULT_CONFIG, {
      terminal: "otty-split", agent: "claude", cwd: "/p", file: undefined, passFile: true,
    });
    expect(r).toEqual({ kind: "shell", cmd: `(otty pane split --direction right --cwd /p --command claude || otty open /p --command claude) && open -a Otty` });
  });

  it("otty quotes a multi-word agent command into a single --command token", () => {
    const cfg: Config = {
      ...DEFAULT_CONFIG,
      agents: { ...DEFAULT_CONFIG.agents, claude: { command: "claude", commandWithFile: "claude {file}" } },
    };
    const r = renderLaunch(cfg, {
      terminal: "otty", agent: "claude", cwd: "/p", file: "/p/a b.ts", passFile: true,
    });
    expect(r).toEqual({ kind: "shell", cmd: `otty open /p --command "claude '/p/a b.ts'" && open -a Otty` });
  });
});

describe("renderLaunch (applescript mode)", () => {
  it("defaults to ghostty-tab", () => {
    expect(DEFAULT_CONFIG.defaultTerminal).toBe("ghostty-tab");
  });

  it("ghostty-split uses surface configuration, not input text", () => {
    const r = renderLaunch(DEFAULT_CONFIG, {
      terminal: "ghostty-split", agent: "claude", cwd: "/tmp/my proj", file: undefined, passFile: true,
    });
    expect(r.kind).toBe("applescript");
    if (r.kind !== "applescript") throw new Error("unreachable");
    expect(r.script).toContain('initial working directory of cfg to "/tmp/my proj"');
    expect(r.script).toContain('set command of cfg to "sh -c \\"trap \'\' INT; (trap - INT; \\\\\\"\\\\$0\\\\\\" -ilc \'claude\'); exec \\\\\\"\\\\$0\\\\\\" -il\\" \\"$SHELL\\""');
    expect(r.script).toContain("split focused terminal of selected tab of front window direction right with configuration cfg");
    expect(r.script).not.toContain("input text");
    expect(r.script).not.toContain("delay ");
  });

  it("ghostty-tab uses surface configuration", () => {
    const r = renderLaunch(DEFAULT_CONFIG, {
      terminal: "ghostty-tab", agent: "claude", cwd: "/p", file: "/p/a b.ts", passFile: true,
    });
    expect(r.kind).toBe("applescript");
    if (r.kind !== "applescript") throw new Error("unreachable");
    expect(r.script).toContain('initial working directory of cfg to "/p"');
    expect(r.script).toContain('set command of cfg to "sh -c \\"trap \'\' INT; (trap - INT; \\\\\\"\\\\$0\\\\\\" -ilc \'claude\'); exec \\\\\\"\\\\$0\\\\\\" -il\\" \\"$SHELL\\""');
    expect(r.script).toContain("new tab in front window with configuration cfg");
    expect(r.script).not.toContain("input text");
  });

  it("ghostty-split embeds agent command with file", () => {
    const cfg: Config = {
      ...DEFAULT_CONFIG,
      agents: { ...DEFAULT_CONFIG.agents, claude: { command: "claude", commandWithFile: "claude {file}" } },
    };
    const r = renderLaunch(cfg, {
      terminal: "ghostty-split", agent: "claude", cwd: "/p", file: "/p/a b.ts", passFile: true,
    });
    if (r.kind !== "applescript") throw new Error("unreachable");
    expect(r.script).toContain(`set command of cfg to "sh -c \\"trap '' INT; (trap - INT; \\\\\\"\\\\$0\\\\\\" -ilc 'claude '\\\\''/p/a b.ts'\\\\'''); exec \\\\\\"\\\\$0\\\\\\" -il\\" \\"$SHELL\\""`);
  });

  it("iterm renders do script (no race)", () => {
    const r = renderLaunch(DEFAULT_CONFIG, {
      terminal: "iterm", agent: "claude", cwd: "/p x", file: undefined, passFile: true,
    });
    if (r.kind !== "applescript") throw new Error("unreachable");
    expect(r.script).toContain(`create window with default profile command "cd '/p x' && claude"`);
    expect(r.script).not.toContain("input text");
  });

  it("terminal.app renders do script (no race)", () => {
    const r = renderLaunch(DEFAULT_CONFIG, {
      terminal: "terminal", agent: "claude", cwd: "/p", file: undefined, passFile: true,
    });
    if (r.kind !== "applescript") throw new Error("unreachable");
    expect(r.script).toContain(`do script "cd '/p' && claude"`);
  });

  it("user-defined applescript template wins over built-in backend", () => {
    const cfg: Config = {
      ...DEFAULT_CONFIG,
      terminals: {
        ghostty: { type: "applescript", script: `x "{cwd}"` },
      },
    };
    const r = renderLaunch(cfg, {
      terminal: "ghostty", agent: "claude", cwd: "/p", file: undefined, passFile: true,
    });
    if (r.kind !== "applescript") throw new Error("unreachable");
    expect(r.script).toBe(`x "/p"`);
  });

  it("applescript-escapes quotes and backslashes in cwd", () => {
    const cfg: Config = {
      ...DEFAULT_CONFIG,
      terminals: {
        test: { type: "applescript", script: `x "{cwd}"` },
      },
    };
    const r = renderLaunch(cfg, {
      terminal: "test", agent: "claude", cwd: `/weird"path\\sub`, file: undefined, passFile: false,
    });
    expect(r.kind).toBe("applescript");
    if (r.kind !== "applescript") throw new Error("unreachable");
    expect(r.script).toBe(`x "/weird\\"path\\\\sub"`);
  });
});
