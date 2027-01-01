import { useMemo, useState } from "react";
import { GitHubReleaseChecker } from "../../update/GitHubReleaseChecker";
import type { UpdateCheckResult } from "../../update/types";
import { APP_VERSION } from "../../app/version";

export function UpdateControl() {
  const checker = useMemo(() => new GitHubReleaseChecker(APP_VERSION), []);
  const [includePrereleases, setIncludePrereleases] = useState(false);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<UpdateCheckResult | null>(null);

  const checkForUpdates = async () => {
    if (checking) return;
    setChecking(true);
    setResult(null);
    try {
      setResult(await checker.check(includePrereleases));
    } catch {
      setResult({
        kind: "unavailable",
        reason: "invalid-response",
        message: "The update check could not be completed. Please try again."
      });
    } finally {
      setChecking(false);
    }
  };

  return <div className="update-control">
    <div className="update-actions">
      <button className="update-check" type="button" onClick={() => void checkForUpdates()} disabled={checking}>
        {checking ? "Checking GitHub…" : "Check for updates"}
      </button>
      <label className="prerelease-option">
        <input
          type="checkbox"
          checked={includePrereleases}
          onChange={event => {
            setIncludePrereleases(event.target.checked);
            setResult(null);
          }}
        />
        Include alphas & prereleases
      </label>
    </div>
    {result?.kind === "up-to-date" && <p className="update-message" role="status">You’re up to date · {APP_VERSION}</p>}
    {result?.kind === "unavailable" && <p className="update-message update-error" role="alert">{result.message}</p>}
    {result?.kind === "available" && <section className="update-notice" aria-live="polite">
      <div>
        <span className="update-eyebrow">UPDATE AVAILABLE · {result.update.channel.toUpperCase()}</span>
        <h3>{result.update.releaseName}</h3>
        <p>You're running {APP_VERSION}. Version {result.update.latestVersion} is available. Would you like to get it?</p>
      </div>
      <a className="update-download" href={result.update.releaseUrl} target="_blank" rel="noopener noreferrer">
        View release & download
      </a>
      <button className="update-dismiss" type="button" onClick={() => setResult(null)} aria-label="Dismiss update notice">Not now</button>
    </section>}
  </div>;
}
