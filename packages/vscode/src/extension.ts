import * as vscode from "vscode";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import {
  loadConfig,
  renderLaunch,
  launch,
  DEFAULT_CONFIG,
  type Config,
  type TerminalEntry,
} from "@open-to-cli/cli";

type ResolveResult =
  | { status: "ok"; path: string }
  | { status: "fallback"; path: string }
  | { status: "missing" };

const APP_FALLBACKS: Record<string, { system: string; userSub: string }> = {
  ghostty: {
    system: "/Applications/Ghostty.app/Contents/MacOS/ghostty",
    userSub: "Applications/Ghostty.app/Contents/MacOS/ghostty",
  },
  wezterm: {
    system: "/Applications/WezTerm.app/Contents/MacOS/wezterm",
    userSub: "Applications/WezTerm.app/Contents/MacOS/wezterm",
  },
  kitty: {
    system: "/Applications/kitty.app/Contents/MacOS/kitty",
    userSub: "Applications/kitty.app/Contents/MacOS/kitty",
  },
};

function resolveTerminalBinary(entry: TerminalEntry | undefined): ResolveResult {
  if (!entry) return { status: "missing" };
  if ("type" in entry && entry.type === "applescript") {
    return { status: "ok", path: "/usr/bin/osascript" };
  }
  if (!("command" in entry)) return { status: "missing" };
  const bin = entry.command.trim().split(/\s+/)[0] ?? "";
  if (!bin) return { status: "missing" };
  if (bin === "osascript") return { status: "ok", path: "/usr/bin/osascript" };
  if (process.platform !== "darwin") return { status: "ok", path: bin };

  const which = spawnSync("/usr/bin/which", [bin], { encoding: "utf8" });
  if (which.status === 0) {
    const out = (which.stdout ?? "").trim();
    if (out) return { status: "ok", path: out };
  }
  const fb = APP_FALLBACKS[bin];
  if (fb) {
    if (existsSync(fb.system)) return { status: "fallback", path: fb.system };
    const userPath = join(homedir(), fb.userSub);
    if (existsSync(userPath)) return { status: "fallback", path: userPath };
  }
  return { status: "missing" };
}

function substituteBinary(command: string, newPath: string): string {
  const trimmed = command.replace(/^\s+/, "");
  const leading = command.slice(0, command.length - trimmed.length);
  const m = trimmed.match(/^\S+/);
  if (!m) return command;
  return leading + newPath + trimmed.slice(m[0].length);
}

function resolveConfigPath(): string {
  const custom = vscode.workspace.getConfiguration("openToCli").get<string>("configPath");
  if (custom && custom.trim()) return custom;
  const base = process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config");
  return join(base, "open-to-cli", "config.json");
}

function readConfigFile(path: string): Config | undefined {
  if (!existsSync(path)) return undefined;
  try { return JSON.parse(readFileSync(path, "utf8")) as Config; }
  catch { return undefined; }
}

function writeConfigPatch(path: string, patch: Partial<Config>): void {
  const existing = readConfigFile(path) ?? ({} as Config);
  const merged = { ...existing, ...patch };
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(merged, null, 2) + "\n", "utf8");
}

async function runLaunch() {
  const cfgPath = resolveConfigPath();

  const editor = vscode.window.activeTextEditor;
  const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath
    ?? (editor ? dirname(editor.document.uri.fsPath) : undefined);
  if (!folder) {
    vscode.window.showErrorMessage("Open to CLI: no workspace or active file to derive cwd from.");
    return;
  }
  const file = editor?.document.uri.fsPath;

  try {
    const cfg = loadConfig(cfgPath);
    const settings = vscode.workspace.getConfiguration("openToCli");
    const passMode = settings.get<string>("passFile") ?? "auto";
    const termOverride = (settings.get<string>("terminal") ?? "").trim();
    const agentOverride = (settings.get<string>("agent") ?? "").trim();

    const effectivePass =
      passMode === "always" ? true :
      passMode === "never"  ? false :
      cfg.passFile;

    if (effectivePass && file) {
      await vscode.env.clipboard.writeText(file);
    }

    const rendered = renderLaunch(cfg, {
      terminal: termOverride || cfg.defaultTerminal,
      agent: agentOverride || cfg.defaultAgent,
      cwd: folder,
      file,
      passFile: effectivePass && !!file,
    });
    launch(rendered);
  } catch (e) {
    vscode.window.showErrorMessage(`Open to CLI: ${(e as Error).message}`);
  }
}

async function runConfigure() {
  const cfgPath = resolveConfigPath();
  const existing = readConfigFile(cfgPath);
  const presetTerminals = Object.keys(DEFAULT_CONFIG.terminals);
  const presetAgents = Object.keys(DEFAULT_CONFIG.agents);

  const terminals = [...new Set([...(existing ? Object.keys(existing.terminals ?? {}) : []), ...presetTerminals])];
  const agents = [...new Set([...(existing ? Object.keys(existing.agents ?? {}) : []), ...presetAgents])];

  let terminal: string | undefined;
  let terminalOverride: { name: string; command: string } | undefined;

  for (;;) {
    const picked = await vscode.window.showQuickPick(terminals, { placeHolder: "Choose terminal" });
    if (!picked) return;
    const entry = existing?.terminals?.[picked] ?? DEFAULT_CONFIG.terminals[picked];
    const result = resolveTerminalBinary(entry);
    if (result.status === "ok") {
      terminal = picked;
      break;
    }
    if (result.status === "fallback") {
      const choice = await vscode.window.showInformationMessage(
        `Found ${picked} at ${result.path} (not on PATH). Save this full path to your config?`,
        "Use full path",
        "Keep as-is",
      );
      terminal = picked;
      if (choice === "Use full path" && entry && "command" in entry) {
        terminalOverride = {
          name: picked,
          command: substituteBinary(entry.command, result.path),
        };
      }
      break;
    }
    const choice = await vscode.window.showWarningMessage(
      `${picked} not found — launch will fail until installed.`,
      "Continue anyway",
      "Reselect",
    );
    if (choice === "Continue anyway") {
      terminal = picked;
      break;
    }
    if (choice !== "Reselect") return;
  }

  if (!terminal) return;
  const agent = await vscode.window.showQuickPick(agents, { placeHolder: "Choose AI CLI" });
  if (!agent) return;
  const passPick = await vscode.window.showQuickPick(["Yes", "No"], { placeHolder: "Pass current file to the AI CLI by default?" });
  if (!passPick) return;

  const patch: Partial<Config> = {
    defaultTerminal: terminal,
    defaultAgent: agent,
    passFile: passPick === "Yes",
  };
  if (terminalOverride) {
    const existingTerms = existing?.terminals ?? {};
    patch.terminals = {
      ...existingTerms,
      [terminalOverride.name]: { command: terminalOverride.command },
    };
  }
  writeConfigPatch(cfgPath, patch);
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
}

export function deactivate() {}
