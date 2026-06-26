import { describe, it, expect } from "vitest";
import { resolveTerminalBinary } from "./resolve.js";
import type { TerminalEntry } from "./types.js";

const darwin = { platform: "darwin" };

describe("resolveTerminalBinary", () => {
  it("applescript entry short-circuits to ok", () => {
    const entry: TerminalEntry = { type: "applescript", script: "tell app ..." };
    const r = resolveTerminalBinary(entry, "ghostty-split", {
      ...darwin,
      which: () => null,
      existsSync: () => false,
    });
    expect(r).toEqual({ status: "ok", path: "/usr/bin/osascript" });
  });

  it("osascript command short-circuits to ok", () => {
    const entry: TerminalEntry = { command: "osascript -e 'tell ...'" };
    const r = resolveTerminalBinary(entry, "iterm", {
      ...darwin,
      which: () => null,
      existsSync: () => false,
    });
    expect(r).toEqual({ status: "ok", path: "/usr/bin/osascript" });
  });

  it("ok when binary is on PATH", () => {
    const entry: TerminalEntry = { command: "ghostty --working-directory={cwd} -e {agent_cmd}" };
    const r = resolveTerminalBinary(entry, "ghostty", {
      ...darwin,
      which: (b) => (b === "ghostty" ? "/opt/homebrew/bin/ghostty" : null),
      existsSync: () => false,
    });
    expect(r).toEqual({ status: "ok", path: "/opt/homebrew/bin/ghostty" });
  });

  it("fallback when not on PATH but .app exists", () => {
    const entry: TerminalEntry = { command: "ghostty --working-directory={cwd} -e {agent_cmd}" };
    const r = resolveTerminalBinary(entry, "ghostty", {
      ...darwin,
      which: () => null,
      existsSync: (p) => p === "/Applications/Ghostty.app/Contents/MacOS/ghostty",
      homedir: () => "/Users/x",
    });
    expect(r).toEqual({
      status: "fallback",
      path: "/Applications/Ghostty.app/Contents/MacOS/ghostty",
    });
  });

  it("fallback check also searches ~/Applications", () => {
    const entry: TerminalEntry = { command: "wezterm start --cwd {cwd} -- {agent_cmd}" };
    const r = resolveTerminalBinary(entry, "wezterm", {
      ...darwin,
      which: () => null,
      existsSync: (p) => p === "/Users/x/Applications/WezTerm.app/Contents/MacOS/wezterm",
      homedir: () => "/Users/x",
    });
    expect(r).toEqual({
      status: "fallback",
      path: "/Users/x/Applications/WezTerm.app/Contents/MacOS/wezterm",
    });
  });

  it("otty falls back to the Otty.app bundle's otty-cli", () => {
    const entry: TerminalEntry = { command: "otty open {cwd} --command {agent_cmd}" };
    const r = resolveTerminalBinary(entry, "otty", {
      ...darwin,
      which: () => null,
      existsSync: (p) => p === "/Applications/Otty.app/Contents/MacOS/otty-cli",
      homedir: () => "/Users/x",
    });
    expect(r).toEqual({
      status: "fallback",
      path: "/Applications/Otty.app/Contents/MacOS/otty-cli",
    });
  });

  it("missing when nothing found", () => {
    const entry: TerminalEntry = { command: "ghostty --foo" };
    const r = resolveTerminalBinary(entry, "ghostty", {
      ...darwin,
      which: () => null,
      existsSync: () => false,
      homedir: () => "/Users/x",
    });
    expect(r).toEqual({ status: "missing" });
  });

  it("non-darwin returns ok unchanged", () => {
    const entry: TerminalEntry = { command: "ghostty --foo" };
    const r = resolveTerminalBinary(entry, "ghostty", {
      platform: "linux",
      which: () => null,
      existsSync: () => false,
    });
    expect(r).toEqual({ status: "ok", path: "ghostty" });
  });
});
