export type ReleaseChannel = "stable" | "prerelease";

export interface GitHubRelease {
  tag_name: string;
  name: string | null;
  draft: boolean;
  prerelease: boolean;
  html_url: string;
  published_at: string | null;
  assets: Array<{ name: string; browser_download_url: string; size: number }>;
}

export interface UpdateCandidate {
  currentVersion: string;
  latestVersion: string;
  releaseName: string;
  releaseUrl: string;
  publishedAt: string | null;
  channel: ReleaseChannel;
  assets: GitHubRelease["assets"];
}

export type UpdateCheckResult =
  | { kind: "available"; update: UpdateCandidate }
  | { kind: "up-to-date"; currentVersion: string }
  | { kind: "unavailable"; reason: "network" | "http" | "invalid-response"; message: string };
