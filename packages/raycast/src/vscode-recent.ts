import { homedir } from "node:os";
import { join } from "node:path";
import { existsSync, readFileSync } from "node:fs";
import initSqlJs from "sql.js/dist/sql-asm.js";

export interface RecentProject {
  name: string;     // basename of folder
  path: string;     // absolute local path
}

const VARIANT_DIRS: Record<string, string> = {
  "Code": "Code",
  "Code - Insiders": "Code - Insiders",
  "Cursor": "Cursor",
};

// VSCode ~1.110 moved `history.recentlyOpenedPathsList` out of
// <userData>/User/globalStorage/state.vscdb into a separate shared-storage DB
// owned by the new ApplicationSharedStorageMain (productService.sharedDataFolderName
// under $HOME, e.g. ~/.vscode-shared/sharedStorage/state.vscdb on stable).
// Forks like Cursor lag behind, so we try the new path first and fall back to
// the legacy globalStorage location.
const SHARED_DIRS: Record<string, string> = {
  "Code": ".vscode-shared",
  "Code - Insiders": ".vscode-insiders-shared",
  "Cursor": ".cursor-shared",
};

function dbCandidates(variant: string): string[] {
  const home = homedir();
  const dir = VARIANT_DIRS[variant] ?? "Code";
  const sharedDir = SHARED_DIRS[variant] ?? ".vscode-shared";
  return [
    join(home, sharedDir, "sharedStorage", "state.vscdb"),
    join(home, "Library", "Application Support", dir, "User", "globalStorage", "state.vscdb"),
  ];
}

function fileUriToPath(uri: string): string | null {
  if (!uri.startsWith("file://")) return null;
  try {
    return decodeURIComponent(new URL(uri).pathname);
  } catch {
    return null;
  }
}

async function readEntries(path: string): Promise<Array<{ folderUri?: string; fileUri?: string }> | null> {
  if (!existsSync(path)) return null;
  const buffer = readFileSync(path);
  const SQL = await initSqlJs();
  const db = new SQL.Database(buffer);
  try {
    const result = db.exec(
      "SELECT value FROM ItemTable WHERE key = 'history.recentlyOpenedPathsList'",
    );
    if (!result.length || !result[0].values.length) return null;
    const raw = result[0].values[0][0] as string;
    const parsed = JSON.parse(raw) as { entries: Array<{ folderUri?: string; fileUri?: string }> };
    return parsed.entries ?? [];
  } finally {
    db.close();
  }
}

export async function getRecentProjects(variant: string): Promise<RecentProject[]> {
  let entries: Array<{ folderUri?: string; fileUri?: string }> | null = null;
  for (const path of dbCandidates(variant)) {
    entries = await readEntries(path);
    if (entries && entries.length) break;
  }
  if (!entries) return [];

  const projects: RecentProject[] = [];
  for (const entry of entries) {
    if (!entry.folderUri) continue;
    const localPath = fileUriToPath(entry.folderUri);
    if (!localPath || !existsSync(localPath)) continue;
    const name = localPath.split("/").pop() ?? localPath;
    projects.push({ name, path: localPath });
  }
  return projects;
}
