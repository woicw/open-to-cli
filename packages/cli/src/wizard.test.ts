import { describe, it, expect } from "vitest";
import { runWizard, type ResolveFn } from "./wizard.js";
import { DEFAULT_CONFIG } from "./presets.js";

const okResolve: ResolveFn = () => ({ status: "ok", path: "/usr/bin/osascript" });

describe("runWizard", () => {
  it("builds config from answers", async () => {
    const answers = ["ghostty", "codex", "y"];
    const ask = async () => answers.shift()!;
    const cfg = await runWizard(DEFAULT_CONFIG, ask, { resolve: okResolve });
    expect(cfg.defaultTerminal).toBe("ghostty");
    expect(cfg.defaultAgent).toBe("codex");
    expect(cfg.passFile).toBe(true);
  });

  it("parses 'n' as false", async () => {
    const answers = ["kitty", "claude", "n"];
    const cfg = await runWizard(
      DEFAULT_CONFIG,
      async () => answers.shift()!,
      { resolve: okResolve },
    );
    expect(cfg.passFile).toBe(false);
  });

  it("substitutes full binary path when resolver returns fallback and user says y", async () => {
    const answers = [
      "ghostty",
      "y", // accept full-path override
      "claude",
      "y",
    ];
    const resolve: ResolveFn = () => ({
      status: "fallback",
      path: "/Applications/Ghostty.app/Contents/MacOS/ghostty",
    });
    const cfg = await runWizard(
      DEFAULT_CONFIG,
      async () => answers.shift()!,
      { resolve, log: () => {} },
    );
    expect(cfg.defaultTerminal).toBe("ghostty");
    const ghostty = cfg.terminals.ghostty;
    expect(ghostty).toBeDefined();
    if (ghostty && "command" in ghostty) {
      expect(ghostty.command).toBe(
        "/Applications/Ghostty.app/Contents/MacOS/ghostty --working-directory={cwd} -e {agent_cmd}",
      );
    } else {
      throw new Error("expected command entry");
    }
  });

  it("re-prompts on missing when user declines", async () => {
    const answers = [
      "ghostty",
      "n", // don't continue
      "kitty",
      "claude",
      "n",
    ];
    let call = 0;
    const resolve: ResolveFn = (_e, name) => {
      call++;
      if (call === 1) return { status: "missing" };
      return { status: "ok", path: `/usr/bin/${name}` };
    };
    const cfg = await runWizard(
      DEFAULT_CONFIG,
      async () => answers.shift()!,
      { resolve, log: () => {} },
    );
    expect(cfg.defaultTerminal).toBe("kitty");
  });
});
