import { execFile } from "node:child_process";

export interface GitInfo {
  branch: string | null;
  dirty: boolean;
}

function run(cmd: string, args: string[], cwd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { cwd, encoding: "utf8", timeout: 3000 }, (err, stdout) => {
      if (err) reject(err);
      else resolve((stdout ?? "").trim());
    });
  });
}

export async function getGitInfo(cwd: string): Promise<GitInfo> {
  try {
    const [branch, status] = await Promise.all([
      run("git", ["rev-parse", "--abbrev-ref", "HEAD"], cwd),
      run("git", ["status", "--porcelain"], cwd),
    ]);
    return { branch: branch || null, dirty: status.length > 0 };
  } catch {
    return { branch: null, dirty: false };
  }
}
