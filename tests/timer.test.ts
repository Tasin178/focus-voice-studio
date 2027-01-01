import { describe, expect, it } from "vitest";
import { FocusTimer } from "../src/timer/FocusTimer";

describe("FocusTimer", () => {
  it("starts, pauses, and resumes from a deadline", () => {
    const timer = new FocusTimer();
    timer.configure(1);
    timer.start(10_000);
    timer.pause(25_000);
    expect(timer.state.remainingMs).toBe(45_000);
    timer.start(50_000);
    expect(timer.tick(95_000).status).toBe("completed");
  });
  it("returns remaining time from the supplied tick clock", () => {
    const timer = new FocusTimer();
    timer.configure(1);
    timer.start(10_000);

    const snapshot = timer.tick(25_000);

    expect(snapshot.status).toBe("running");
    expect(snapshot.remainingMs).toBe(45_000);
    expect(snapshot.deadlineMs).toBe(70_000);
  });
  it("marks the session complete when pause races with the deadline", () => {
    const timer = new FocusTimer();
    timer.configure(1);
    timer.start(10_000);
    timer.pause(70_000);
    expect(timer.state.status).toBe("completed");
    expect(timer.state.remainingMs).toBe(0);
  });

  it("rejects non-finite clock values", () => {
    const timer = new FocusTimer();
    expect(() => timer.start(Number.NaN)).toThrow(RangeError);
    expect(() => timer.tick(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it("resets to the configured duration", () => {
    const timer = new FocusTimer();
    timer.configure(50);
    timer.start(1_000);
    timer.reset();
    expect(timer.state.remainingMs).toBe(3_000_000);
    expect(timer.state.status).toBe("idle");
  });
});
