/// <reference types="@raycast/api">

/* 🚧 🚧 🚧
 * This file is auto-generated from the extension's manifest.
 * Do not modify manually. Instead, update the `package.json` file.
 * 🚧 🚧 🚧 */

/* eslint-disable @typescript-eslint/ban-types */

type ExtensionPreferences = {
  /** Terminal - Override default terminal (empty = use config.json) */
  "terminal": "" | "ghostty" | "ghostty-tab" | "ghostty-split" | "iterm" | "iterm-tab" | "kitty" | "wezterm" | "terminal",
  /** Agent - Override default AI CLI agent (empty = use config.json) */
  "agent": "" | "claude" | "codex",
  /** VSCode Variant - Which VSCode variant to read recent projects from */
  "vscodeVariant": "Code" | "Code - Insiders" | "Cursor",
  /** Config Path - Custom path to open-to-cli config.json (empty = default) */
  "configPath": string
}

/** Preferences accessible in all the extension's commands */
declare type Preferences = ExtensionPreferences

declare namespace Preferences {
  /** Preferences accessible in the `open-to-cli` command */
  export type OpenToCli = ExtensionPreferences & {}
}

declare namespace Arguments {
  /** Arguments passed to the `open-to-cli` command */
  export type OpenToCli = {}
}

