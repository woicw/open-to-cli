import { describe, it, expect, vi } from "vitest";
import { launch } from "./launch.js";

describe("launch", () => {
  it("passes shell-rendered command to spawner with detached+ignore", () => {
    const spawner = vi.fn().mockReturnValue({ unref: vi.fn() });
    launch({ kind: "shell", cmd: "echo hello" }, { spawner });
    expect(spawner).toHaveBeenCalledWith(
      expect.any(String),
      ["-c", "echo hello"],
      expect.objectContaining({ detached: true, stdio: "ignore" }),
    );
  });

  it("writes applescript to temp file and invokes osascript", () => {
    const spawner = vi.fn().mockReturnValue({ unref: vi.fn() });
    const tempWriter = vi.fn().mockReturnValue("/tmp/opc-osa-xxx/script.applescript");
    launch({ kind: "applescript", script: 'tell application "Ghostty" to activate' }, { spawner, tempWriter });
    expect(tempWriter).toHaveBeenCalledWith('tell application "Ghostty" to activate');
    expect(spawner).toHaveBeenCalledWith(
      "osascript",
      ["/tmp/opc-osa-xxx/script.applescript"],
      expect.objectContaining({ detached: true, stdio: "ignore" }),
    );
  });

  it("throws launch error wrapping spawner error", () => {
    const spawner = vi.fn(() => { throw new Error("ENOENT"); });
    expect(() => launch({ kind: "shell", cmd: "bad" }, { spawner })).toThrow(/ENOENT/);
  });
});
