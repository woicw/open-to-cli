# Open to CLI

Open a configured terminal at your project directory and launch an AI CLI — from VS Code, Raycast, or the shell.

## Packages

| Package | Description |
|---------|-------------|
| [`@open-to-cli/cli`](packages/cli) | Core CLI (`opc`) — terminal launcher with built-in presets |
| [VS Code extension](packages/vscode) | Editor-title icon and commands for one-click launch |
| [Raycast extension](packages/raycast) | List recent VS Code/Cursor projects and launch with one keystroke |

## Install

**CLI** (for shell, Raycast, aliases):

```bash
npm i -g @open-to-cli/cli
```

**VS Code**: search for "Open to CLI" in the Marketplace.

**Raycast**: build locally from `packages/raycast` (`ray build && ray develop`).

## Quick start

```bash
opc config --init   # pick terminal + agent + whether to pass the current file
opc                 # launch
```

Without any config file, defaults are `ghostty-split` + `claude` + `passFile=true`.

## Configuration

Location: `~/.config/open-to-cli/config.json` (respects `XDG_CONFIG_HOME`).

```json
{
  "defaultTerminal": "ghostty-split",
  "defaultAgent": "claude",
  "passFile": true,
  "terminals": {
    "ghostty": { "command": "ghostty --working-directory={cwd} -e {agent_cmd}" }
  },
  "agents": {
    "claude": { "command": "claude", "commandWithFile": "claude {file}" },
    "codex":  { "command": "codex",  "commandWithFile": "codex {file}" }
  }
}
```

### Terminals

Built-in presets (each supports one or more launch modes):

| Preset | Modes | Notes |
|--------|-------|-------|
| `ghostty` | window, tab, split | AppleScript for tab/split; CLI for window |
| `otty` | window, tab, split | `otty` control CLI; tab/split need a running window |
| `iterm` | window, tab | AppleScript |
| `kitty` | window | CLI |
| `wezterm` | window | CLI |
| `terminal` | window | macOS Terminal.app, AppleScript |

Use `<backend>-<mode>` to select a mode, e.g. `ghostty-split`, `iterm-tab`. Plain `ghostty` means `ghostty` window mode.

Override any preset or add custom entries with a `command` template:

- `{cwd}` — working directory
- `{agent_cmd}` — rendered agent command

#### AppleScript-mode terminals

Tab/split modes use AppleScript to talk to the terminal app directly (no `PATH` requirement). Script placeholders: `{cwd}` (raw path), `{cwd_shell}` (shell-escaped), `{agent_cmd}` (shell-escaped, then AppleScript-escaped).

### Agents

Each agent defines:

- `command` — invoked when no file is passed
- `commandWithFile` — invoked when a file path is available and `passFile` is true; `{file}` placeholder

If `--file` is provided, `passFile` is true, and the agent defines `commandWithFile`, it is used; otherwise `command`.

All path substitutions are shell-escaped.

## CLI

```
opc                       # default terminal + agent, cwd = process.cwd()
opc --cwd <path>
opc --file <path>
opc --terminal <name>
opc --agent <name>
opc --no-file             # override passFile=true
opc --config <path>       # alternate config file
opc config                # open/create the config file
opc config --init         # interactive wizard
opc list                  # list configured terminals + agents
```

Exit codes: `0` ok, `1` missing/invalid config, `2` unknown terminal/agent, `3` spawn failed.

## VS Code extension

- Editor-title icon (`$(terminal)`) for one-click launch on the active file.
- Commands: `Open to CLI: Launch` / `Configure` / `Open Config File`
- Settings: `openToCli.configPath` — override config file path

Resolves `cwd` from the first workspace folder (falling back to the active file's directory) and `file` from the active editor.

## Raycast extension

Browse recent VS Code / VS Code Insiders / Cursor projects and launch with a configured terminal + agent. Preferences:

- **Terminal** / **Agent** — override config.json defaults
- **VSCode Variant** — which editor's recent projects to list
- **Config Path** — custom config.json location

## License

MIT. See [LICENSE](LICENSE).
