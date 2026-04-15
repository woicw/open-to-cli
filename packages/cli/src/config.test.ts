import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig, saveConfig, defaultConfigPath } from "./config.js";
import { DEFAULT_CONFIG } from "./presets.js";

let dir: string;
let path: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "opc-"));
  path = join(dir, "config.json");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("loadConfig", () => {
  it("returns defaults when file missing", () => {
    const cfg = loadConfig(path);
    expect(cfg).toEqual(DEFAULT_CONFIG);
  });

  it("deep-merges user file over defaults", () => {
    writeFileSync(path, JSON.stringify({
      defaultAgent: "codex",
      agents: { custom: { command: "mybot" } },
    }));
    const cfg = loadConfig(path);
    expect(cfg.defaultAgent).toBe("codex");
    expect(cfg.agents.claude.command).toBe("claude");
    expect(cfg.agents.custom.command).toBe("mybot");
  });

  it("throws with line info on invalid JSON", () => {
    writeFileSync(path, "{ not json");
    expect(() => loadConfig(path)).toThrow(/JSON/);
  });
});

describe("saveConfig", () => {
  it("writes pretty JSON and creates dir", () => {
    const nested = join(dir, "a", "b", "config.json");
    saveConfig(nested, { ...DEFAULT_CONFIG, defaultAgent: "codex" });
    expect(existsSync(nested)).toBe(true);
    const parsed = JSON.parse(readFileSync(nested, "utf8"));
    expect(parsed.defaultAgent).toBe("codex");
  });
});

describe("defaultConfigPath", () => {
  it("points at ~/.config/open-to-cli/config.json", () => {
    expect(defaultConfigPath()).toMatch(/\.config\/open-to-cli\/config\.json$/);
  });
});
