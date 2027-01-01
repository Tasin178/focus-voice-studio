export type TimerStatus = "idle" | "running" | "paused" | "completed";

export interface TimerSnapshot {
  status: TimerStatus;
  durationMs: number;
  remainingMs: number;
  deadlineMs: number | null;
}

export class FocusTimer {
  private snapshot: TimerSnapshot = { status: "idle", durationMs: 25 * 60_000, remainingMs: 25 * 60_000, deadlineMs: null };

  get state(): TimerSnapshot {
    return { ...this.snapshot, remainingMs: this.remaining() };
  }

  configure(minutes: number): void {
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 180) throw new RangeError("Timer must be 1–180 minutes");
    if (this.snapshot.status === "running") throw new Error("Pause or reset before changing duration");
    const durationMs = Math.round(minutes * 60_000);
    this.snapshot = { status: "idle", durationMs, remainingMs: durationMs, deadlineMs: null };
  }

  start(now = Date.now()): void {
    if (!Number.isFinite(now)) throw new RangeError("Timer timestamp must be finite.");
    if (this.snapshot.status === "completed") this.reset();
    if (this.snapshot.status === "running") return;
    this.snapshot.deadlineMs = now + this.snapshot.remainingMs;
    this.snapshot.status = "running";
  }

  pause(now = Date.now()): void {
    if (!Number.isFinite(now)) throw new RangeError("Timer timestamp must be finite.");
    if (this.snapshot.status !== "running") return;
    const remainingMs = Math.max(0, (this.snapshot.deadlineMs ?? now) - now);
    this.snapshot.deadlineMs = null;
    this.snapshot.remainingMs = remainingMs;
    this.snapshot.status = remainingMs === 0 ? "completed" : "paused";
  }

  reset(): void {
    this.snapshot = { status: "idle", durationMs: this.snapshot.durationMs, remainingMs: this.snapshot.durationMs, deadlineMs: null };
  }

  private remaining(): number {
    if (this.snapshot.status === "running" && this.snapshot.deadlineMs !== null) {
      return Math.max(0, this.snapshot.deadlineMs - Date.now());
    }
    return this.snapshot.remainingMs;
  }

  tick(now = Date.now()): TimerSnapshot {
    if (!Number.isFinite(now)) throw new RangeError("Timer timestamp must be finite.");
    if (this.snapshot.status === "running" && this.snapshot.deadlineMs !== null && now >= this.snapshot.deadlineMs) {
      this.snapshot = { ...this.snapshot, status: "completed", remainingMs: 0, deadlineMs: null };
    }
    return this.state;
  }
}
