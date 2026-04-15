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
  .action(async function (this: Command) {
    const opts = this.optsWithGlobals();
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
  .action(function (this: Command) {
    const opts = this.optsWithGlobals();
    const cfg = loadConfig(opts.config);
    console.log("Terminals:", Object.keys(cfg.terminals).join(", "));
    console.log("Agents:   ", Object.keys(cfg.agents).join(", "));
    console.log(`Default:   ${cfg.defaultTerminal} + ${cfg.defaultAgent} (passFile=${cfg.passFile})`);
  });

program.parseAsync(process.argv);
