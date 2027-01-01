import { describe, expect, it, vi } from "vitest";
import { GitHubReleaseChecker } from "../src/update/GitHubReleaseChecker";
import type { GitHubRelease } from "../src/update/types";

function release(tag: string, prerelease = false): GitHubRelease {
  return {
    tag_name: tag,
    name: tag,
    draft: false,
    prerelease,
    html_url: `https://github.com/Tasin178/focus-voice-studio/releases/tag/${tag}`,
    published_at: "2027-01-01T00:00:00Z",
    assets: []
  };
}

function mockFetch(releases: GitHubRelease[]) {
  return vi.fn<typeof fetch>().mockResolvedValue({
    ok: true,
    json: async () => releases
  } as Response);
}

describe("GitHubReleaseChecker", () => {
  it("finds the newest stable release and ignores prereleases by default", async () => {
    const fetcher = mockFetch([release("v0.2.0-alpha.3", true), release("v0.1.1"), release("v0.1.0")]);
    const checker = new GitHubReleaseChecker("0.1.0", fetcher);
    const result = await checker.check();
    expect(result.kind).toBe("available");
    if (result.kind === "available") expect(result.update.latestVersion).toBe("0.1.1");
  });

  it("includes a newer alpha when the prerelease option is enabled", async () => {
    const checker = new GitHubReleaseChecker("0.1.0-alpha.1", mockFetch([
      release("v0.1.0", false),
      release("v0.2.0-alpha.3", true),
      release("v0.2.0-alpha.2", true)
    ]));
    const result = await checker.check(true);
    expect(result.kind).toBe("available");
    if (result.kind === "available") {
      expect(result.update.latestVersion).toBe("0.2.0-alpha.3");
      expect(result.update.channel).toBe("prerelease");
    }
  });

  it("reports up-to-date when no newer eligible release exists", async () => {
    const checker = new GitHubReleaseChecker("0.2.0", mockFetch([release("v0.2.0"), release("v0.3.0-beta.1", true)]));
    await expect(checker.check()).resolves.toEqual({ kind: "up-to-date", currentVersion: "0.2.0" });
  });

  it("reports network failures without throwing into the UI", async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
    const checker = new GitHubReleaseChecker("0.1.0", fetcher);
    const result = await checker.check();
    expect(result.kind).toBe("unavailable");
    if (result.kind === "unavailable") expect(result.reason).toBe("network");
  });

  it("rejects invalid current versions", () => {
    expect(() => new GitHubReleaseChecker("not-a-version", fetch)).toThrow();
  });
});
