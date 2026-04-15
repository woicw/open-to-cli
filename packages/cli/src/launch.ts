import { spawn, type SpawnOptions } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RenderedCommand } from "./render.js";

type Spawner = (cmd: string, args: string[], opts: SpawnOptions) => { unref: () => void };
type TempWriter = (script: string) => string;

export interface LaunchDeps {
  spawner?: Spawner;
  tempWriter?: TempWriter;
}

function defaultTempWriter(script: string): string {
  const dir = mkdtempSync(join(tmpdir(), "opc-osa-"));
  const path = join(dir, "script.applescript");
  writeFileSync(path, script, "utf8");
  return path;
}

export function launch(rendered: RenderedCommand, deps: LaunchDeps = {}): void {
  const fn: Spawner = deps.spawner ?? ((c, a, o) => spawn(c, a, o) as any);
  try {
    if (rendered.kind === "applescript") {
      const write = deps.tempWriter ?? defaultTempWriter;
      const path = write(rendered.script);
      const child = fn("osascript", [path], { detached: true, stdio: "ignore" });
      child.unref();
      return;
    }
    const shell = process.env.SHELL || "/bin/sh";
    const child = fn(shell, ["-c", rendered.cmd], { detached: true, stdio: "ignore" });
    child.unref();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(`spawn failed: ${msg}`);
  }
}
