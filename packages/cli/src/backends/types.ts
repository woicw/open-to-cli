import { quote } from "shell-quote";
import type { RenderedCommand } from "../render.js";

export type LaunchMode = "window" | "tab" | "split";

export interface LaunchContext {
  cwd: string;
  cmd: string;
}

export interface TerminalBackend {
  id: string;
  modes: readonly LaunchMode[];
  render(mode: LaunchMode, ctx: LaunchContext): RenderedCommand;
}

export function shellEscapeValue(value: string): string {
  return quote([value]);
}

export function applescriptEscape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}
