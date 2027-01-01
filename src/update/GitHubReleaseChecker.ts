import type { GitHubRelease, UpdateCheckResult } from "./types";

const RELEASE_PAGE_PREFIX = "https://github.com/Tasin178/focus-voice-studio/releases/tag/";

const RELEASES_API = "https://api.github.com/repos/Tasin178/focus-voice-studio/releases?per_page=100";
const VERSION_PATTERN = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

interface ParsedVersion {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[] | null;
}

function parseVersion(input: string): ParsedVersion | null {
  const match = VERSION_PATTERN.exec(input.trim());
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split(".") : null
  };
}

function compareVersions(left: string, right: string): number {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) throw new Error("GitHub release contains an invalid semantic version.");
  for (const key of ["major", "minor", "patch"] as const) {
    if (a[key] !== b[key]) return a[key] > b[key] ? 1 : -1;
  }
  if (!a.prerelease && !b.prerelease) return 0;
  if (!a.prerelease) return 1;
  if (!b.prerelease) return -1;
  const length = Math.max(a.prerelease.length, b.prerelease.length);
  for (let i = 0; i < length; i++) {
    const x = a.prerelease[i];
    const y = b.prerelease[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const xn = /^\d+$/.test(x);
    const yn = /^\d+$/.test(y);
    if (xn && yn) return Number(x) > Number(y) ? 1 : -1;
    if (xn !== yn) return xn ? -1 : 1;
    return x > y ? 1 : -1;
  }
  return 0;
}

export class GitHubReleaseChecker {
  constructor(
    private readonly currentVersion: string,
    private readonly fetcher: typeof fetch = fetch
  ) {
    if (!parseVersion(currentVersion)) throw new Error("Current app version must be valid semantic version.");
  }

  async check(includePrereleases = false): Promise<UpdateCheckResult> {
    let response: Response;
    try {
      response = await this.fetcher(RELEASES_API, {
        headers: { Accept: "application/vnd.github+json" }
      });
    } catch {
      return { kind: "unavailable", reason: "network", message: "Could not connect to GitHub. Check your connection and try again." };
    }
    if (!response.ok) {
      return { kind: "unavailable", reason: "http", message: `GitHub returned HTTP ${response.status}. Please try again later.` };
    }

    let releases: GitHubRelease[];
    try {
      const data: unknown = await response.json();
      if (!Array.isArray(data)) throw new Error("Expected a release list.");
      releases = data as GitHubRelease[];
    } catch {
      return { kind: "unavailable", reason: "invalid-response", message: "GitHub returned release data that could not be read." };
    }

    const candidates = releases
      .filter(release => !release.draft && (includePrereleases || !release.prerelease))
      .filter(release => typeof release.tag_name === "string" && parseVersion(release.tag_name))
      .filter(release => typeof release.html_url === "string" && release.html_url.startsWith(RELEASE_PAGE_PREFIX))
      .sort((a, b) => compareVersions(b.tag_name, a.tag_name));
    const latest = candidates[0];
    if (!latest || compareVersions(latest.tag_name, this.currentVersion) <= 0) {
      return { kind: "up-to-date", currentVersion: this.currentVersion };
    }

    return {
      kind: "available",
      update: {
        currentVersion: this.currentVersion,
        latestVersion: latest.tag_name.replace(/^v/, ""),
        releaseName: latest.name?.trim() || latest.tag_name,
        releaseUrl: latest.html_url,
        publishedAt: latest.published_at,
        channel: latest.prerelease ? "prerelease" : "stable",
        assets: latest.assets.filter(asset => typeof asset.name === "string" && typeof asset.browser_download_url === "string")
      }
    };
  }
}
