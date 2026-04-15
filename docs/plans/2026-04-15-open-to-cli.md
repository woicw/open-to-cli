# open-to-cli Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Ship a Node.js CLI (`opc`) that launches a configured external terminal at a project directory running a configured AI CLI, plus a thin VSCode extension with an editor-title icon that shells out to the CLI.

**Architecture:** pnpm monorepo with two packages: `packages/cli` (Node.js + TypeScript, published to npm) and `packages/vscode` (VSCode extension, published to Marketplace). CLI is the single source of launch logic; extension only collects `cwd` / current file and spawns the CLI. Config lives in `~/.config/open-to-cli/config.json`.

**Tech Stack:** Node.js 20+, TypeScript, pnpm workspaces, `commander` (argv), `shell-quote` (escape), `vitest` (tests), `@types/vscode`, `vsce` (package/publish).

**Design reference:** `docs/plans/2026-04-15-open-to-cli-design.md`

---

## Task 0: Repo bootstrap (git + workspace)

**Files:**
- Create: `.gitignore`
- Create: `pnpm-workspace.yaml`
- Modify: `package.json` (existing root)

**Step 1: Init git**

Run:
```bash
cd /Users/woic/woicw/open-to-cli
git init -b main
```
Expected: `Initialized empty Git repository`.

**Step 2: Write `.gitignore`**

```gitignore
node_modules/
dist/
*.vsix
.DS_Store
coverage/
.vscode-test/
```

**Step 3: Write `pnpm-workspace.yaml`**

```yaml
packages:
  - "packages/*"
```

**Step 4: Update root `package.json`**

Overwrite with:
```json
{
  "name": "open-to-cli",
  "version": "0.0.0",
  "private": true,
  "packageManager": "pnpm@10.17.0",
  "scripts": {
    "build": "pnpm -r build",
    "test": "pnpm -r test",
    "typecheck": "pnpm -r typecheck"
  }
}
```

**Step 5: Commit**

```bash
git add -A
git commit -m "chore: init pnpm workspace"
```

---

## Task 1: CLI package scaffold

**Files:**
- Create: `packages/cli/package.json`
- Create: `packages/cli/tsconfig.json`
- Create: `packages/cli/vitest.config.ts`
- Create: `packages/cli/src/index.ts`
- Create: `packages/cli/tsup.config.ts`

**Step 1: `packages/cli/package.json`**

```json
{
  "name": "@open-to-cli/cli",
  "version": "0.0.1",
  "description": "Open a configured terminal at the current project and run a configured AI CLI",
  "type": "module",
  "bin": {
    "opc": "./dist/index.js",
    "open-to-cli": "./dist/index.js"
  },
  "files": ["dist"],
  "scripts": {
    "build": "tsup",
    "dev": "tsup --watch",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "commander": "^12.1.0",
    "shell-quote": "^1.8.1"
  },
  "devDependencies": {
    "@types/node": "^20.12.0",
    "@types/shell-quote": "^1.7.5",
    "tsup": "^8.3.0",
    "typescript": "^5.5.0",
    "vitest": "^2.1.0"
  }
}
```

**Step 2: `packages/cli/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "types": ["node"]
  },
  "include": ["src"]
}
```

**Step 3: `packages/cli/tsup.config.ts`**

```ts
import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node20",
  clean: true,
  banner: { js: "#!/usr/bin/env node" },
});
```

**Step 4: `packages/cli/vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";
export default defineConfig({ test: { environment: "node" } });
```

**Step 5: placeholder entry `packages/cli/src/index.ts`**

```ts
export {};
```

**Step 6: Install & typecheck**

```bash
cd /Users/woic/woicw/open-to-cli
pnpm install
pnpm --filter @open-to-cli/cli typecheck
```
Expected: exit 0.

**Step 7: Commit**

```bash
git add -A
git commit -m "chore(cli): scaffold package"
```

---

## Task 2: Config loader (TDD)

**Files:**
- Create: `packages/cli/src/config.ts`
- Create: `packages/cli/src/types.ts`
- Create: `packages/cli/src/presets.ts`
- Test: `packages/cli/src/config.test.ts`

**Step 1: Define types `packages/cli/src/types.ts`**

```ts
export interface TerminalEntry { command: string }
export interface AgentEntry { command: string; commandWithFile?: string }

export interface Config {
  defaultTerminal: string;
  defaultAgent: string;
  passFile: boolean;
  terminals: Record<string, TerminalEntry>;
  agents: Record<string, AgentEntry>;
}
```

**Step 2: Presets `packages/cli/src/presets.ts`**

```ts
import type { Config } from "./types.js";

export const DEFAULT_CONFIG: Config = {
  defaultTerminal: "ghostty",
  defaultAgent: "claude",
  passFile: true,
  terminals: {
    ghostty: { command: "ghostty --working-directory={cwd} -e {agent_cmd}" },
    kitty:   { command: "kitty --directory={cwd} {agent_cmd}" },
    wezterm: { command: "wezterm start --cwd {cwd} -- {agent_cmd}" },
    iterm:   { command: "osascript -e 'tell application \"iTerm\" to create window with default profile command \"cd {cwd} && {agent_cmd}\"'" },
    terminal:{ command: "osascript -e 'tell application \"Terminal\" to do script \"cd {cwd} && {agent_cmd}\"'" },
  },
  agents: {
    claude: { command: "claude", commandWithFile: "claude {file}" },
    codex:  { command: "codex",  commandWithFile: "codex {file}" },
  },
};
```

**Step 3: Write failing tests `packages/cli/src/config.test.ts`**

```ts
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
```

**Step 4: Run tests, confirm failure**

```bash
pnpm --filter @open-to-cli/cli test
```
Expected: fails — module `./config.js` not found.

**Step 5: Implement `packages/cli/src/config.ts`**

```ts
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { DEFAULT_CONFIG } from "./presets.js";
import type { Config } from "./types.js";

export function defaultConfigPath(): string {
  const base = process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config");
  return join(base, "open-to-cli", "config.json");
}

function deepMerge<T>(base: T, override: Partial<T>): T {
  const out: any = Array.isArray(base) ? [...(base as any)] : { ...(base as any) };
  for (const [k, v] of Object.entries(override ?? {})) {
    const b = (base as any)?.[k];
    if (v && typeof v === "object" && !Array.isArray(v) && b && typeof b === "object") {
      out[k] = deepMerge(b, v as any);
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function loadConfig(path = defaultConfigPath()): Config {
  if (!existsSync(path)) return DEFAULT_CONFIG;
  const raw = readFileSync(path, "utf8");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(`Invalid JSON in ${path}: ${msg}`);
  }
  return deepMerge(DEFAULT_CONFIG, parsed as Partial<Config>);
}

export function saveConfig(path: string, cfg: Config): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(cfg, null, 2) + "\n", "utf8");
}
```

**Step 6: Run tests, confirm pass**

```bash
pnpm --filter @open-to-cli/cli test
```
Expected: 5 passed.

**Step 7: Commit**

```bash
git add -A
git commit -m "feat(cli): config load/save with deep merge"
```

---

## Task 3: Template renderer (TDD)

**Files:**
- Create: `packages/cli/src/render.ts`
- Test: `packages/cli/src/render.test.ts`

**Step 1: Failing tests `packages/cli/src/render.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { renderLaunch } from "./render.js";
import { DEFAULT_CONFIG } from "./presets.js";

describe("renderLaunch", () => {
  it("renders ghostty + claude without file", () => {
    const cmd = renderLaunch(DEFAULT_CONFIG, {
      terminal: "ghostty", agent: "claude", cwd: "/tmp/my proj", file: undefined, passFile: true,
    });
    expect(cmd).toBe(`ghostty --working-directory='/tmp/my proj' -e claude`);
  });

  it("uses commandWithFile when file present and passFile", () => {
    const cmd = renderLaunch(DEFAULT_CONFIG, {
      terminal: "ghostty", agent: "claude", cwd: "/p", file: "/p/a b.ts", passFile: true,
    });
    expect(cmd).toBe(`ghostty --working-directory=/p -e claude '/p/a b.ts'`);
  });

  it("falls back to command when passFile=false", () => {
    const cmd = renderLaunch(DEFAULT_CONFIG, {
      terminal: "ghostty", agent: "claude", cwd: "/p", file: "/p/x.ts", passFile: false,
    });
    expect(cmd).toBe(`ghostty --working-directory=/p -e claude`);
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
});
```

**Step 2: Run and confirm fail**

```bash
pnpm --filter @open-to-cli/cli test
```
Expected: new tests fail (module missing).

**Step 3: Implement `packages/cli/src/render.ts`**

```ts
import { quote } from "shell-quote";
import type { Config } from "./types.js";

export interface LaunchParams {
  terminal: string;
  agent: string;
  cwd: string;
  file: string | undefined;
  passFile: boolean;
}

function shellEscape(value: string): string {
  return quote([value]);
}

function applyTemplate(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}

export function renderLaunch(cfg: Config, p: LaunchParams): string {
  const term = cfg.terminals[p.terminal];
  if (!term) throw new Error(`Unknown terminal "${p.terminal}"`);
  const agent = cfg.agents[p.agent];
  if (!agent) throw new Error(`Unknown agent "${p.agent}"`);

  const useFile = p.passFile && p.file && agent.commandWithFile;
  const agentTpl = useFile ? agent.commandWithFile! : agent.command;
  const agentCmd = applyTemplate(agentTpl, {
    file: p.file ? shellEscape(p.file) : "",
  }).trim();

  return applyTemplate(term.command, {
    cwd: shellEscape(p.cwd),
    agent_cmd: agentCmd,
  });
}
```

**Step 4: Tests pass**

```bash
pnpm --filter @open-to-cli/cli test
```
Expected: all green.

**Step 5: Commit**

```bash
git add -A
git commit -m "feat(cli): template renderer with shell escaping"
```

---

## Task 4: Launcher (spawn detached)

**Files:**
- Create: `packages/cli/src/launch.ts`
- Test: `packages/cli/src/launch.test.ts`

**Step 1: Failing test `packages/cli/src/launch.test.ts`**

Use dependency-injected spawner so we don't actually fork shells in tests.

```ts
import { describe, it, expect, vi } from "vitest";
import { launch } from "./launch.js";

describe("launch", () => {
  it("passes rendered command to spawner with detached+ignore", () => {
    const spawner = vi.fn().mockReturnValue({ unref: vi.fn() });
    launch("echo hello", { spawner });
    expect(spawner).toHaveBeenCalledWith(
      expect.any(String),
      ["-c", "echo hello"],
      expect.objectContaining({ detached: true, stdio: "ignore" }),
    );
  });

  it("throws launch error wrapping spawner error", () => {
    const spawner = vi.fn(() => { throw new Error("ENOENT"); });
    expect(() => launch("bad", { spawner })).toThrow(/ENOENT/);
  });
});
```

**Step 2: Run — expect fail**

```bash
pnpm --filter @open-to-cli/cli test
```

**Step 3: Implement `packages/cli/src/launch.ts`**

```ts
import { spawn, type SpawnOptions } from "node:child_process";

type Spawner = (cmd: string, args: string[], opts: SpawnOptions) => { unref: () => void };

export interface LaunchDeps { spawner?: Spawner }

export function launch(renderedCmd: string, deps: LaunchDeps = {}): void {
  const fn: Spawner = deps.spawner ?? ((c, a, o) => spawn(c, a, o) as any);
  const shell = process.env.SHELL || "/bin/sh";
  try {
    const child = fn(shell, ["-c", renderedCmd], { detached: true, stdio: "ignore" });
    child.unref();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(`spawn failed: ${msg}`);
  }
}
```

**Step 4: Tests pass**

```bash
pnpm --filter @open-to-cli/cli test
```

**Step 5: Commit**

```bash
git add -A
git commit -m "feat(cli): detached spawn launcher"
```

---

## Task 5: Wizard (interactive config init)

**Files:**
- Create: `packages/cli/src/wizard.ts`
- Test: `packages/cli/src/wizard.test.ts`

**Step 1: Failing test (inject prompt function)**

```ts
import { describe, it, expect } from "vitest";
import { runWizard } from "./wizard.js";
import { DEFAULT_CONFIG } from "./presets.js";

describe("runWizard", () => {
  it("builds config from answers", async () => {
    const answers = ["ghostty", "codex", "y"];
    const ask = async () => answers.shift()!;
    const cfg = await runWizard(DEFAULT_CONFIG, ask);
    expect(cfg.defaultTerminal).toBe("ghostty");
    expect(cfg.defaultAgent).toBe("codex");
    expect(cfg.passFile).toBe(true);
  });

  it("parses 'n' as false", async () => {
    const answers = ["kitty", "claude", "n"];
    const cfg = await runWizard(DEFAULT_CONFIG, async () => answers.shift()!);
    expect(cfg.passFile).toBe(false);
  });
});
```

**Step 2: Run, confirm fail.**

**Step 3: Implement `packages/cli/src/wizard.ts`**

```ts
import type { Config } from "./types.js";

export type AskFn = (question: string) => Promise<string>;

export async function runWizard(base: Config, ask: AskFn): Promise<Config> {
  const terms = Object.keys(base.terminals).join(", ");
  const agents = Object.keys(base.agents).join(", ");
  const terminal = (await ask(`Terminal (${terms}): `)).trim() || base.defaultTerminal;
  const agent = (await ask(`Agent (${agents}): `)).trim() || base.defaultAgent;
  const passRaw = (await ask("Pass current file by default? (y/n): ")).trim().toLowerCase();
  const passFile = passRaw.startsWith("y");
  return { ...base, defaultTerminal: terminal, defaultAgent: agent, passFile };
}

export function createStdinAsker(): AskFn {
  const { createInterface } = require("node:readline/promises") as typeof import("node:readline/promises");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return async (q) => {
    const a = await rl.question(q);
    return a;
  };
}
```

**Step 4: Tests pass; commit**

```bash
pnpm --filter @open-to-cli/cli test
git add -A && git commit -m "feat(cli): interactive config wizard"
```

---

## Task 6: CLI entry (commander wiring)

**Files:**
- Modify: `packages/cli/src/index.ts`

**Step 1: Replace entry file**

```ts
import { Command } from "commander";
import { existsSync } from "node:fs";
import { loadConfig, saveConfig, defaultConfigPath } from "./config.js";
import { DEFAULT_CONFIG } from "./presets.js";
import { renderLaunch } from "./render.js";
import { launch } from "./launch.js";
import { createStdinAsker, runWizard } from "./wizard.js";

const program = new Command();
program.name("opc").description("Open a configured terminal at a project and run an AI CLI");

program
  .option("--cwd <path>", "project directory", process.cwd())
  .option("--file <path>", "active file path")
  .option("--terminal <name>", "override default terminal")
  .option("--agent <name>", "override default agent")
  .option("--no-file", "do not pass file even if passFile=true")
  .option("--config <path>", "config file path", defaultConfigPath())
  .action(async (opts) => {
    try {
      const cfg = loadConfig(opts.config);
      const rendered = renderLaunch(cfg, {
        terminal: opts.terminal ?? cfg.defaultTerminal,
        agent: opts.agent ?? cfg.defaultAgent,
        cwd: opts.cwd,
        file: opts.file,
        passFile: cfg.passFile && opts.file !== false && !!opts.file,
      });
      launch(rendered);
    } catch (e) {
      console.error((e as Error).message);
      process.exit(e instanceof Error && /Unknown (terminal|agent)/.test(e.message) ? 2 : 1);
    }
  });

const config = program.command("config").description("Manage config");
config
  .option("--init", "interactive wizard")
  .option("--config <path>", "config file path", defaultConfigPath())
  .action(async (opts) => {
    if (opts.init) {
      const base = existsSync(opts.config) ? loadConfig(opts.config) : DEFAULT_CONFIG;
      const ask = createStdinAsker();
      const next = await runWizard(base, ask);
      saveConfig(opts.config, next);
      console.log(`Saved ${opts.config}`);
      return;
    }
    if (!existsSync(opts.config)) saveConfig(opts.config, DEFAULT_CONFIG);
    console.log(opts.config);
  });

program
  .command("list")
  .option("--config <path>", "config file path", defaultConfigPath())
  .action((opts) => {
    const cfg = loadConfig(opts.config);
    console.log("Terminals:", Object.keys(cfg.terminals).join(", "));
    console.log("Agents:   ", Object.keys(cfg.agents).join(", "));
    console.log(`Default:   ${cfg.defaultTerminal} + ${cfg.defaultAgent} (passFile=${cfg.passFile})`);
  });

program.parseAsync(process.argv);
```

**Step 2: Build**

```bash
pnpm --filter @open-to-cli/cli build
```
Expected: `dist/index.js` created, typecheck clean.

**Step 3: Smoke test**

```bash
node packages/cli/dist/index.js list --config /tmp/opc-smoke.json
node packages/cli/dist/index.js --terminal ghostty --agent claude --cwd /tmp --config /tmp/opc-smoke.json
```
Expected: first prints terminals/agents list; second spawns a ghostty window (skip second if ghostty not installed — run with a test terminal entry pointing at `echo`).

**Step 4: Commit**

```bash
git add -A
git commit -m "feat(cli): commander entrypoint with launch/config/list"
```

---

## Task 7: VSCode extension scaffold

**Files:**
- Create: `packages/vscode/package.json`
- Create: `packages/vscode/tsconfig.json`
- Create: `packages/vscode/src/extension.ts`
- Create: `packages/vscode/.vscodeignore`

**Step 1: `packages/vscode/package.json`**

```json
{
  "name": "open-to-cli-vscode",
  "displayName": "Open to CLI",
  "description": "Open an external terminal at the current project running an AI CLI",
  "version": "0.0.1",
  "publisher": "woic",
  "engines": { "vscode": "^1.90.0" },
  "main": "./dist/extension.js",
  "activationEvents": ["onStartupFinished"],
  "contributes": {
    "commands": [
      { "command": "openToCli.launch",      "title": "Open to CLI: Launch",           "icon": "$(terminal)" },
      { "command": "openToCli.configure",   "title": "Open to CLI: Configure" },
      { "command": "openToCli.openConfig",  "title": "Open to CLI: Open Config File" }
    ],
    "menus": {
      "editor/title": [
        { "command": "openToCli.launch", "group": "navigation", "when": "resourceScheme == file" }
      ]
    },
    "configuration": {
      "title": "Open to CLI",
      "properties": {
        "openToCli.configPath": { "type": "string", "default": "", "description": "Path to config.json (empty = ~/.config/open-to-cli/config.json)" },
        "openToCli.cliPath":    { "type": "string", "default": "opc", "description": "CLI binary path or name" }
      }
    }
  },
  "scripts": {
    "build": "tsup",
    "typecheck": "tsc --noEmit",
    "package": "vsce package",
    "test": "echo 'manual smoke via F5'"
  },
  "devDependencies": {
    "@types/node": "^20.12.0",
    "@types/vscode": "^1.90.0",
    "@vscode/vsce": "^3.0.0",
    "tsup": "^8.3.0",
    "typescript": "^5.5.0"
  }
}
```

**Step 2: `packages/vscode/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "CommonJS",
    "moduleResolution": "Node",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "types": ["node", "vscode"]
  },
  "include": ["src"]
}
```

**Step 3: `packages/vscode/tsup.config.ts`**

```ts
import { defineConfig } from "tsup";
export default defineConfig({
  entry: ["src/extension.ts"],
  format: ["cjs"],
  target: "node20",
  external: ["vscode"],
  clean: true,
});
```

**Step 4: `packages/vscode/.vscodeignore`**

```
src/**
tsconfig.json
tsup.config.ts
node_modules/**
!node_modules/(nothing)
```

**Step 5: Placeholder `src/extension.ts`**

```ts
import * as vscode from "vscode";
export function activate(_ctx: vscode.ExtensionContext) {}
export function deactivate() {}
```

**Step 6: Install & typecheck**

```bash
pnpm install
pnpm --filter open-to-cli-vscode typecheck
```

**Step 7: Commit**

```bash
git add -A
git commit -m "chore(vscode): scaffold extension package"
```

---

## Task 8: Extension — launch + configure + openConfig

**Files:**
- Modify: `packages/vscode/src/extension.ts`

**Step 1: Replace `src/extension.ts`**

```ts
import * as vscode from "vscode";
import { spawn, execFile } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

interface Config {
  defaultTerminal: string;
  defaultAgent: string;
  passFile: boolean;
  terminals: Record<string, { command: string }>;
  agents: Record<string, { command: string; commandWithFile?: string }>;
}

function resolveConfigPath(): string {
  const custom = vscode.workspace.getConfiguration("openToCli").get<string>("configPath");
  if (custom && custom.trim()) return custom;
  const base = process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config");
  return join(base, "open-to-cli", "config.json");
}

function resolveCli(): string {
  return vscode.workspace.getConfiguration("openToCli").get<string>("cliPath") || "opc";
}

function readConfig(path: string): Config | undefined {
  if (!existsSync(path)) return undefined;
  try { return JSON.parse(readFileSync(path, "utf8")) as Config; }
  catch { return undefined; }
}

function writeConfigPatch(path: string, patch: Partial<Config>): void {
  const existing = readConfig(path) ?? ({} as Config);
  const merged = { ...existing, ...patch };
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(merged, null, 2) + "\n", "utf8");
}

async function runLaunch() {
  const cfgPath = resolveConfigPath();
  if (!existsSync(cfgPath)) {
    const pick = await vscode.window.showInformationMessage(
      "Open to CLI is not configured yet.", "Configure now", "Cancel",
    );
    if (pick === "Configure now") await vscode.commands.executeCommand("openToCli.configure");
    return;
  }

  const editor = vscode.window.activeTextEditor;
  const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath
    ?? (editor ? dirname(editor.document.uri.fsPath) : undefined);
  if (!folder) {
    vscode.window.showErrorMessage("Open to CLI: no workspace or active file to derive cwd from.");
    return;
  }
  const file = editor?.document.uri.fsPath;

  const cli = resolveCli();
  const args = ["--cwd", folder, "--config", cfgPath];
  if (file) args.push("--file", file);

  const child = spawn(cli, args, { detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let stderr = "";
  child.stderr?.on("data", (c) => { stderr += c.toString(); });
  child.on("error", (e) => vscode.window.showErrorMessage(`Open to CLI: ${e.message}`));
  child.on("exit", (code) => {
    if (code && code !== 0) vscode.window.showErrorMessage(`Open to CLI failed (${code}): ${stderr.trim()}`);
  });
  child.unref();
}

async function runConfigure() {
  const cfgPath = resolveConfigPath();
  const existing = readConfig(cfgPath);
  const presetTerminals = ["ghostty", "kitty", "wezterm", "iterm", "terminal"];
  const presetAgents = ["claude", "codex"];

  const terminals = [...new Set([...(existing ? Object.keys(existing.terminals ?? {}) : []), ...presetTerminals])];
  const agents = [...new Set([...(existing ? Object.keys(existing.agents ?? {}) : []), ...presetAgents])];

  const terminal = await vscode.window.showQuickPick(terminals, { placeHolder: "Choose terminal" });
  if (!terminal) return;
  const agent = await vscode.window.showQuickPick(agents, { placeHolder: "Choose AI CLI" });
  if (!agent) return;
  const passPick = await vscode.window.showQuickPick(["Yes", "No"], { placeHolder: "Pass current file to the AI CLI by default?" });
  if (!passPick) return;

  writeConfigPatch(cfgPath, { defaultTerminal: terminal, defaultAgent: agent, passFile: passPick === "Yes" });
  vscode.window.showInformationMessage(`Open to CLI: saved ${cfgPath}`);
}

async function runOpenConfig() {
  const cfgPath = resolveConfigPath();
  if (!existsSync(cfgPath)) {
    mkdirSync(dirname(cfgPath), { recursive: true });
    writeFileSync(cfgPath, "{}\n", "utf8");
  }
  const doc = await vscode.workspace.openTextDocument(cfgPath);
  await vscode.window.showTextDocument(doc);
}

export function activate(ctx: vscode.ExtensionContext) {
  ctx.subscriptions.push(
    vscode.commands.registerCommand("openToCli.launch", runLaunch),
    vscode.commands.registerCommand("openToCli.configure", runConfigure),
    vscode.commands.registerCommand("openToCli.openConfig", runOpenConfig),
  );

  // Optional: PATH hint on first activation
  execFile(resolveCli(), ["--help"], (err) => {
    if (err) {
      vscode.window.showWarningMessage(
        `Open to CLI: '${resolveCli()}' not found on PATH. Install with: npm i -g @open-to-cli/cli`,
      );
    }
  });
}

export function deactivate() {}
```

**Step 2: Build**

```bash
pnpm --filter open-to-cli-vscode build
```
Expected: `dist/extension.js` created.

**Step 3: Manual smoke**

Open `packages/vscode` in VSCode, press `F5`. In the Extension Host:
1. Open any file → confirm terminal icon appears top-right.
2. Click icon with no config → "Configure now" prompt → run wizard.
3. Click icon again → external terminal opens at workspace root running chosen agent.
4. Run palette command "Open to CLI: Open Config File" → JSON opens.

Note in the PR/commit message that automated E2E is skipped by design.

**Step 4: Commit**

```bash
git add -A
git commit -m "feat(vscode): launch/configure/openConfig commands + title icon"
```

---

## Task 9: README + LICENSE

**Files:**
- Create: `README.md`
- Create: `LICENSE`

**Step 1: `README.md`** — document install, config schema, usage for both CLI and extension. Reference design doc.

**Step 2: `LICENSE`** — MIT.

**Step 3: Commit**

```bash
git add -A
git commit -m "docs: readme + license"
```

---

## Task 10: Pre-publish verification

**Step 1: Full build + tests**

```bash
pnpm -r typecheck
pnpm -r test
pnpm -r build
```
Expected: all green.

**Step 2: CLI pack dry-run**

```bash
cd packages/cli
npm pack --dry-run
```
Expected: only `dist/`, `package.json`, README are included.

**Step 3: Extension package**

```bash
cd packages/vscode
pnpm exec vsce package
```
Expected: `.vsix` produced; no errors.

**Step 4: Install the .vsix locally**

```bash
code --install-extension open-to-cli-vscode-0.0.1.vsix
```
Manually confirm icon + commands work against an installed `opc`.

**Step 5: Commit any fixes, tag**

```bash
git add -A && git commit -m "chore: pre-publish polish" || true
git tag v0.0.1
```

Publish (separate, manual step, not part of the plan): `npm publish` from `packages/cli`, `vsce publish` from `packages/vscode`.

---

## Coverage checklist

- [x] CLI: config load/save, deep merge, defaults, JSON error surface
- [x] CLI: template render with shell escaping, file/no-file branching, unknown terminal/agent errors
- [x] CLI: detached spawn with DI
- [x] CLI: wizard (testable via injected ask)
- [x] CLI: commander wiring for launch/config/list + exit codes
- [x] Extension: title icon, three commands, first-run prompt, PATH check
- [x] Docs + license + packaging verification
