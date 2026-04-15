import type { Config, TerminalEntry } from "./types.js";
import {
  resolveTerminalBinary,
  substituteBinary,
  type ResolveResult,
} from "./resolve.js";
import { knownTerminalKeys, legacyEntryFor } from "./backends/index.js";

export type AskFn = (question: string) => Promise<string>;

export type ResolveFn = (entry: TerminalEntry, name: string) => ResolveResult;

export interface WizardDeps {
  resolve?: ResolveFn;
  log?: (msg: string) => void;
}

export async function runWizard(
  base: Config,
  ask: AskFn,
  deps: WizardDeps = {},
): Promise<Config> {
  const resolve: ResolveFn =
    deps.resolve ?? ((entry, name) => resolveTerminalBinary(entry, name));
  const log = deps.log ?? ((m: string) => console.error(m));

  const allKeys = Array.from(new Set([...knownTerminalKeys(), ...Object.keys(base.terminals)]));
  const terms = allKeys.join(", ");
  const agents = Object.keys(base.agents).join(", ");

  let terminal = base.defaultTerminal;
  let terminals = base.terminals;

  // Loop until the user accepts (or overrides) the resolution.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const picked = (await ask(`Terminal (${terms}): `)).trim() || base.defaultTerminal;
    const entry: TerminalEntry | undefined = base.terminals[picked] ?? legacyEntryFor(picked) ?? undefined;
    if (!entry) {
      log(`Unknown terminal '${picked}'. Try one of: ${terms}`);
      continue;
    }
    const result = resolve(entry, picked);
    if (result.status === "ok") {
      terminal = picked;
      break;
    }
    if (result.status === "fallback") {
      const yn = (await ask(
        `Found ${picked} at ${result.path} (not on PATH). Save this full path to your config? (y/n): `,
      ))
        .trim()
        .toLowerCase();
      terminal = picked;
      if (yn.startsWith("y") && "command" in entry) {
        const newCommand = substituteBinary(entry.command, result.path);
        terminals = {
          ...terminals,
          [picked]: { ...entry, command: newCommand },
        };
      }
      break;
    }
    // missing
    const yn = (await ask(
      `${picked} not found — launch will fail until installed. Continue anyway? (y/n): `,
    ))
      .trim()
      .toLowerCase();
    if (yn.startsWith("y")) {
      terminal = picked;
      break;
    }
    // else: re-prompt
  }

  const agent = (await ask(`Agent (${agents}): `)).trim() || base.defaultAgent;
  const passRaw = (await ask("Pass current file by default? (y/n): ")).trim().toLowerCase();
  const passFile = passRaw.startsWith("y");
  return {
    ...base,
    terminals,
    defaultTerminal: terminal,
    defaultAgent: agent,
    passFile,
  };
}

export function createStdinAsker(): AskFn {
  const { createInterface } = require("node:readline/promises") as typeof import("node:readline/promises");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return async (q) => {
    const a = await rl.question(q);
    return a;
  };
}
