import { afterEach, describe, expect, it, vi } from "vitest";

import { countdownCopy, eventHasEnded, qrSecondsLeft, qrWindow, ticketHrefFromEntries, ticketPositionLabel } from "@/lib/tickets/pass-ui";

describe("pass screen helpers", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("changes the QR slot every 30 seconds against the server clock", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-19T16:00:00.000Z"));
    const first = qrWindow(Date.now(), 0);
    expect(qrSecondsLeft(Date.now(), 0)).toBeGreaterThan(0);
    expect(qrSecondsLeft(Date.now(), 0)).toBeLessThanOrEqual(30);
    vi.setSystemTime(new Date("2026-12-19T16:00:30.000Z"));
    expect(qrWindow(Date.now(), 0)).toBe(first + 1);
  });

  it("writes the numeric countdown when motion is reduced", () => {
    expect(countdownCopy(12, false)).toBe("New code in 12s");
    expect(countdownCopy(12, true)).toBe("Refreshes in 12 s");
    expect(ticketPositionLabel(1, 3)).toBe("Ticket 2 of 3");
  });

  it("derives an ended event from endsAt", () => {
    const now = Date.parse("2026-12-20T12:00:00.000Z");
    expect(eventHasEnded("2026-12-19T20:00:00.000Z", now)).toBe(true);
    expect(eventHasEnded("2026-12-21T20:00:00.000Z", now)).toBe(false);
    expect(eventHasEnded(null, now)).toBe(false);
  });

  it("points Your ticket at one cached pass and at find when there are several", () => {
    expect(ticketHrefFromEntries([])).toBe("/find");
    expect(ticketHrefFromEntries([{ reference: "example", tickets: 1, token: "skip" }])).toBe("/find");
    expect(ticketHrefFromEntries([{ reference: "order-1", tickets: 1, token: "tok-1" }])).toBe("/pass/tok-1");
    expect(ticketHrefFromEntries([{ reference: "order-1", tickets: 2, token: null }])).toBe("/find");
    expect(
      ticketHrefFromEntries([
        { reference: "order-1", tickets: 1, token: "tok-1" },
        { reference: "order-2", tickets: 1, token: "tok-2" },
      ]),
    ).toBe("/find");
  });
});
