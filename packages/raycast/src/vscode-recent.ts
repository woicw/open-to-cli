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

function dbPath(variant: string): string {
  const dir = VARIANT_DIRS[variant] ?? "Code";
  return join(
    homedir(),
    "Library",
    "Application Support",
    dir,
    "User",
    "globalStorage",
    "state.vscdb",
  );
}

function fileUriToPath(uri: string): string | null {
  if (!uri.startsWith("file://")) return null;
  try {
    return decodeURIComponent(new URL(uri).pathname);
  } catch {
    return null;
  }
}

export async function getRecentProjects(variant: string): Promise<RecentProject[]> {
  const path = dbPath(variant);
  if (!existsSync(path)) return [];

  const buffer = readFileSync(path);
  const SQL = await initSqlJs();
  const db = new SQL.Database(buffer);

  try {
    const result = db.exec(
      "SELECT value FROM ItemTable WHERE key = 'history.recentlyOpenedPathsList'"
    );
    if (!result.length || !result[0].values.length) return [];

    const raw = result[0].values[0][0] as string;
    const parsed = JSON.parse(raw) as { entries: Array<{ folderUri?: string; fileUri?: string }> };

    const projects: RecentProject[] = [];
    for (const entry of parsed.entries) {
      if (!entry.folderUri) continue;
      const localPath = fileUriToPath(entry.folderUri);
      if (!localPath || !existsSync(localPath)) continue;
      const name = localPath.split("/").pop() ?? localPath;
      projects.push({ name, path: localPath });
    }
    return projects;
  } finally {
    db.close();
  }
}
