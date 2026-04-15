# open-to-cli — Design

Date: 2026-04-15

## Goal

From VSCode, via an editor-title icon or a command, open a configured external terminal (e.g. ghostty) at the current project directory and launch a configured AI CLI (e.g. claude / codex). The same behavior must be usable outside VSCode (Raycast, shell aliases). First-time selection persists; subsequent launches are one click. Configuration is editable at any time.

## Architecture

Two layers:

- **`open-to-cli` CLI** (core). Node.js + TypeScript. Published to npm. Binaries: `opc` (short) and `open-to-cli`. Responsibilities: load config, select terminal + agent, render launch command via templates, spawn the terminal process detached.
- **VSCode extension** (thin shell). Registers commands and an editor-title icon. On click, reads the workspace folder and active file path, then shells out to the CLI. Contains no launch logic.

Rationale: the CLI is independently usable anywhere; the extension is small and easy to maintain.

## Configuration

Single source of truth: `~/.config/open-to-cli/config.json`.

```json
{
  "defaultTerminal": "ghostty",
  "defaultAgent": "claude",
  "passFile": true,
  "terminals": {
    "ghostty": { "command": "ghostty --working-directory={cwd} -e {agent_cmd}" },
    "iterm":   { "command": "..." }
  },
  "agents": {
    "claude": { "command": "claude", "commandWithFile": "claude {file}" },
    "codex":  { "command": "codex",  "commandWithFile": "codex {file}" }
  }
}
```

- Built-in presets for common terminals: ghostty, iTerm, kitty, wezterm, Terminal.app. Users can override any preset or add custom entries.
- Agents define `command` (no file) and optional `commandWithFile` (used when a file path is available and `passFile` is true).
- Placeholders: `{cwd}`, `{agent_cmd}` in terminal templates; `{file}` in agent templates. All path substitutions are shell-escaped.

## CLI Interface

```
opc                           # default terminal + agent, cwd = process.cwd()
opc --cwd <path>
opc --file <path>
opc --terminal <name>
opc --agent <name>
opc --no-file                 # override passFile=true
opc config                    # open/create config.json
opc config --init             # interactive wizard
opc list                      # list configured terminals + agents
```

Selection rule: if `--file` provided, `passFile` is true, and the agent defines `commandWithFile`, use `commandWithFile`; otherwise `command`.

Spawn: `child_process.spawn(shell, ['-c', rendered], { detached: true, stdio: 'ignore' }).unref()`.

Exit codes: `0` ok; `1` missing/invalid config; `2` unknown terminal/agent name; `3` spawn failed.

## VSCode Extension

`package.json` contributes:

- Commands:
  - `openToCli.launch` — "Open to CLI: Launch" (icon `$(terminal)`)
  - `openToCli.configure` — "Open to CLI: Configure"
  - `openToCli.openConfig` — "Open to CLI: Open Config File"
- Menu: `editor/title` shows `openToCli.launch` with `when: resourceScheme == file`.
- Settings:
  - `openToCli.configPath` (default empty → `~/.config/open-to-cli/config.json`)
  - `openToCli.cliPath` (default `opc`)

Launch flow:

1. Resolve `cwd` from `workspace.workspaceFolders[0]`; fall back to the active file's directory.
2. Resolve `file` from `activeTextEditor.document.uri.fsPath` (may be empty).
3. If config file missing → toast + trigger `openToCli.configure`.
4. Spawn `opc --cwd <cwd> [--file <file>]` detached.
5. On failure, surface stderr via `window.showErrorMessage`.

Configure wizard (`window.showQuickPick` x 3):

1. Pick terminal (presets + existing + "Custom template…").
2. Pick agent (same pattern).
3. Ask whether to pass current file by default.
4. Persist `defaultTerminal`, `defaultAgent`, `passFile` to `config.json` (create if missing, merge if present).

## Project Structure

pnpm workspace:

```
open-to-cli/
├── package.json
├── pnpm-workspace.yaml
├── packages/
│   ├── cli/
│   │   ├── src/
│   │   │   ├── index.ts          # bin entry
│   │   │   ├── config.ts         # load/save/merge JSON
│   │   │   ├── render.ts         # template + shell-escape
│   │   │   ├── launch.ts         # spawn
│   │   │   ├── wizard.ts         # `opc config --init`
│   │   │   └── presets.ts        # built-in terminals
│   │   └── package.json
│   └── vscode/
│       ├── src/extension.ts
│       └── package.json
└── docs/plans/2026-04-15-open-to-cli-design.md
```

Dependencies kept minimal: `commander` (argv parsing), `shell-quote` (escaping). Everything else from `node:*`.

## Testing

- Vitest unit tests for CLI: config merging, template rendering, placeholder escaping, preset overrides.
- Integration tests: replace real terminal commands with `echo`; assert the final shell command string.
- VSCode extension: manual smoke via `F5` Extension Host. No automated E2E.

## Distribution

- CLI: `npm publish` as `@open-to-cli/cli`; users install with `npm i -g @open-to-cli/cli`.
- Extension: `vsce package` + `vsce publish`. README instructs installing the CLI first.
- Extension activation check: if `opc` is not on `PATH`, show a toast with the install command.

## Error Boundaries

- JSON parse failure → show line number; suggest `opc config --init` to reset.
- Terminal spawn failure → message clarifies whether the terminal binary is missing or the custom template is wrong.
- Paths with spaces/special chars → handled by `shell-quote` during render.
