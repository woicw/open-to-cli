import {
  List,
  ActionPanel,
  Action,
  getPreferenceValues,
  showToast,
  Toast,
  popToRoot,
  Icon,
  Cache,
} from "@raycast/api";
import { useState, useEffect, useCallback } from "react";
import { homedir } from "node:os";
import { statSync } from "node:fs";
import { loadConfig, renderLaunch, launch } from "@open-to-cli/cli";
import { getRecentProjects, type RecentProject } from "./vscode-recent";
import { getGitInfo, type GitInfo } from "./git-info";

interface Preferences {
  terminal: string;
  agent: string;
  vscodeVariant: string;
  configPath: string;
}

interface EnrichedProject extends RecentProject {
  git: GitInfo;
  mtime: Date | null;
}

const cache = new Cache({ namespace: "recent-projects" });
const CACHE_TTL = 5 * 60_000; // 5 minutes

const VARIANT_APPS: Record<string, string> = {
  "Code": "Visual Studio Code",
  "Code - Insiders": "Visual Studio Code - Insiders",
  "Cursor": "Cursor",
};

const NO_GIT: GitInfo = { branch: null, dirty: false };

function shortenPath(p: string): string {
  const home = homedir();
  return p.startsWith(home) ? "~" + p.slice(home.length) : p;
}

function relativeTime(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

function getMtime(path: string): Date | null {
  try {
    return statSync(path).mtime;
  } catch {
    return null;
  }
}

function readCache(variant: string): EnrichedProject[] | null {
  const cacheKey = `projects-${variant}`;
  const cacheTimeKey = `projects-time-${variant}`;
  const cached = cache.get(cacheKey);
  const cachedTime = cache.get(cacheTimeKey);
  if (!cached || !cachedTime || Date.now() - Number(cachedTime) >= CACHE_TTL) return null;
  return JSON.parse(cached, (key, value) =>
    key === "mtime" && value ? new Date(value) : value,
  );
}

function writeCache(variant: string, projects: EnrichedProject[]) {
  cache.set(`projects-${variant}`, JSON.stringify(projects));
  cache.set(`projects-time-${variant}`, String(Date.now()));
}

function useRecentProjects(variant: string) {
  const [projects, setProjects] = useState<EnrichedProject[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    // Phase 1: show cache immediately
    const cached = readCache(variant);
    if (cached) {
      setProjects(cached);
      setIsLoading(false);
      return;
    }

    // Phase 2: load project list (no git yet) — show fast
    const raw = await getRecentProjects(variant);
    const withoutGit: EnrichedProject[] = raw.map((p) => ({
      ...p,
      git: NO_GIT,
      mtime: getMtime(p.path),
    }));
    setProjects(withoutGit);
    setIsLoading(false);

    // Phase 3: fill in git info progressively
    const enriched = [...withoutGit];
    const BATCH = 5;
    for (let i = 0; i < enriched.length; i += BATCH) {
      const batch = enriched.slice(i, i + BATCH);
      const gitResults = await Promise.all(batch.map((p) => getGitInfo(p.path)));
      for (let j = 0; j < batch.length; j++) {
        enriched[i + j] = { ...enriched[i + j], git: gitResults[j] };
      }
      setProjects([...enriched]);
    }

    writeCache(variant, enriched);
  }, [variant]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { projects, isLoading };
}

function launchProject(projectPath: string, prefs: Preferences) {
  try {
    const cfg = loadConfig(prefs.configPath || undefined);
    const terminal = prefs.terminal || cfg.defaultTerminal;
    const agent = prefs.agent || cfg.defaultAgent;

    const rendered = renderLaunch(cfg, {
      terminal,
      agent,
      cwd: projectPath,
      file: undefined,
      passFile: false,
    });

    launch(rendered);
    popToRoot();
  } catch (e) {
    showToast({
      style: Toast.Style.Failure,
      title: "Launch failed",
      message: (e as Error).message,
    });
  }
}

export default function Command() {
  const prefs = getPreferenceValues<Preferences>();
  const { projects, isLoading } = useRecentProjects(prefs.vscodeVariant);

  return (
    <List isLoading={isLoading} searchBarPlaceholder="Search projects...">
      {projects.map((project) => {
        const subtitle = [
          shortenPath(project.path),
          project.git.branch
            ? project.git.branch + (project.git.dirty ? " ✎" : "")
            : null,
        ]
          .filter(Boolean)
          .join(" · ");

        const accessories: List.Item.Accessory[] = [];
        if (project.mtime) {
          accessories.push({ text: relativeTime(project.mtime) });
        }

        return (
          <List.Item
            key={project.path}
            title={project.name}
            subtitle={subtitle}
            accessories={accessories}
            actions={
              <ActionPanel>
                <Action
                  title="Launch in Terminal"
                  icon={Icon.Terminal}
                  onAction={() => launchProject(project.path, prefs)}
                />
                <Action.Open
                  title="Open in VSCode"
                  target={project.path}
                  application={VARIANT_APPS[prefs.vscodeVariant] ?? "Visual Studio Code"}
                />
                <Action.CopyToClipboard
                  title="Copy Path"
                  content={project.path}
                />
              </ActionPanel>
            }
          />
        );
      })}
    </List>
  );
}
