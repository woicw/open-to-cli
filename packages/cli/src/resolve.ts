import { existsSync as realExistsSync } from "node:fs";
import { homedir as realHomedir } from "node:os";
import { spawnSync } from "node:child_process";
import type { TerminalEntry } from "./types.js";

export type ResolveResult =
  | { status: "ok"; path: string }
  | { status: "fallback"; path: string }
  | { status: "missing" };

export interface ResolveDeps {
  platform?: string;
  which?: (bin: string) => string | null;
  existsSync?: (p: string) => boolean;
  homedir?: () => string;
}

interface AppFallback {
  system: string;  // /Applications/<Name>.app/Contents/MacOS/<bin>
  userSub: string; // subpath under ~/Applications
}

const APP_FALLBACKS: Record<string, AppFallback> = {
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
  // The `otty` command resolves to the bundle's otty-cli when not on PATH.
  otty: {
    system: "/Applications/Otty.app/Contents/MacOS/otty-cli",
    userSub: "Applications/Otty.app/Contents/MacOS/otty-cli",
  },
};

function defaultWhich(bin: string): string | null {
  const r = spawnSync("/usr/bin/which", [bin], { encoding: "utf8" });
  if (r.status === 0) {
    const out = (r.stdout ?? "").trim();
    if (out) return out;
  }
  return null;
}

export function extractFirstToken(command: string): string {
  return command.trim().split(/\s+/)[0] ?? "";
}

export function substituteBinary(command: string, newPath: string): string {
  const trimmed = command.replace(/^\s+/, "");
  const leading = command.slice(0, command.length - trimmed.length);
  const m = trimmed.match(/^\S+/);
  if (!m) return command;
  return leading + newPath + trimmed.slice(m[0].length);
}

export function resolveTerminalBinary(
  entry: TerminalEntry,
  _name: string,
  deps: ResolveDeps = {},
): ResolveResult {
  const platform = deps.platform ?? process.platform;
  const which = deps.which ?? defaultWhich;
  const existsSync = deps.existsSync ?? realExistsSync;
  const homedir = deps.homedir ?? realHomedir;

  if ("type" in entry && entry.type === "applescript") {
    return { status: "ok", path: "/usr/bin/osascript" };
  }
  if (!("command" in entry)) return { status: "missing" };

  const bin = extractFirstToken(entry.command);
  if (!bin) return { status: "missing" };

  if (bin === "osascript") return { status: "ok", path: "/usr/bin/osascript" };

  if (platform !== "darwin") {
    return { status: "ok", path: bin };
  }

  const found = which(bin);
  if (found) return { status: "ok", path: found };

  const fallback = APP_FALLBACKS[bin];
  if (fallback) {
    if (existsSync(fallback.system)) {
      return { status: "fallback", path: fallback.system };
    }
    const userPath = `${homedir()}/${fallback.userSub}`;
    if (existsSync(userPath)) {
      return { status: "fallback", path: userPath };
    }
  }

  return { status: "missing" };
}
