import { afterEach, describe, expect, it, vi } from "vitest";

import { checkoutMessage, extendMessage } from "@/lib/checkout/copy";
import { dropHeldCheckout, payAttemptKey, payStorageKey, reserveStorageKey } from "@/components/event/hold";
import {
  BUYER_API_CODES,
  formatPrompt,
  promptAnnouncement,
  promptPhase,
  promptRemaining,
  statusPollRuns,
  orderTotalPesewas,
  promptNetwork,
} from "@/lib/checkout/pay-ui";

describe("payment countdown", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts 3:00 down to 0:00 and then the still-checking phase", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-09T12:00:00.000Z"));
    const started = Date.now();
    expect(formatPrompt(promptRemaining(started, Date.now()))).toBe("3:00");
    vi.setSystemTime(started + 60_000);
    expect(formatPrompt(promptRemaining(started, Date.now()))).toBe("2:00");
    expect(promptPhase(promptRemaining(started, Date.now()), true)).toBe("running");
    vi.setSystemTime(started + 180_000);
    expect(formatPrompt(promptRemaining(started, Date.now()))).toBe("0:00");
    expect(promptPhase(promptRemaining(started, Date.now()), true)).toBe("still");
    expect(promptPhase(0, false)).toBe("settled");
  });

  it("announces the countdown only at 60 and 30 seconds", () => {
    const spoken: number[] = [];
    for (let second = 180; second >= 0; second -= 1) {
      const note = promptAnnouncement(second * 1000);
      if (note) spoken.push(second);
    }
    expect(spoken).toEqual([60, 30]);
    expect(promptAnnouncement(58_000)).toBeNull();
    expect(promptAnnouncement(60_000)).toMatch(/60 seconds/);
    expect(promptAnnouncement(30_000)).toMatch(/30 seconds/);
  });

  it("stops automatic status reads when the sheet, prompt, or hold is finished", () => {
    const live = { open: true, waiting: true, localStub: false, promptEnded: false, holdEnded: false };
    expect(statusPollRuns(live)).toBe(true);
    expect(statusPollRuns({ ...live, open: false })).toBe(false);
    expect(statusPollRuns({ ...live, promptEnded: true })).toBe(false);
    expect(statusPollRuns({ ...live, holdEnded: true })).toBe(false);
    expect(statusPollRuns({ ...live, waiting: false })).toBe(false);
    expect(statusPollRuns({ ...live, localStub: true })).toBe(false);
  });

  it("names the pending network and keeps Telecel and AT off the MTN dial steps", () => {
    expect(promptNetwork("mtn")).toEqual({
      short: "MTN",
      name: "MTN",
      others: "Telecel Cash and AT Money",
      dial: true,
    });
    expect(promptNetwork("telecel").dial).toBe(false);
    expect(promptNetwork("at").dial).toBe(false);
    expect(promptNetwork("telecel").name).toBe("Telecel Cash");
  });

  it("reads the order total from camelCase or snake_case", () => {
    expect(orderTotalPesewas({ buyerTotalPesewas: 10964 })).toBe(10964);
    expect(orderTotalPesewas({ buyer_total_pesewas: 5558 })).toBe(5558);
    expect(orderTotalPesewas({ buyerTotalPesewas: 0 })).toBe(0);
    expect(orderTotalPesewas({ quote: { buyer_total_pesewas: 5558 } })).toBe(5558);
    expect(orderTotalPesewas({ buyerTotalPesewas: 10964, buyer_total_pesewas: 5558 })).toBe(10964);
    expect(orderTotalPesewas({ buyerTotalPesewas: "5558" })).toBeNull();
    expect(orderTotalPesewas(null)).toBeNull();
    expect(orderTotalPesewas({})).toBeNull();
  });
});

describe("buyer copy", () => {
  it("covers every checkout code without Paystack wording", () => {
    for (const code of BUYER_API_CODES) {
      const text = code === "not_yet" || code === "already_extended" ? extendMessage(code) : checkoutMessage(code);
      expect(text, code).not.toBe("Something went wrong. Try again in a moment.");
      expect(text.toLowerCase(), code).not.toContain("paystack");
      expect(text.toLowerCase(), code).not.toContain("test keys");
    }
    expect(checkoutMessage("not_active")).toBe("This code isn't working right now.");
    expect(extendMessage("not_active")).toBe("Your tickets are no longer held.");
    expect(checkoutMessage("use_free_claim")).toBe(
      "This code covers the full price, so there's nothing to pay here. Start again without the code to pay for a ticket.",
    );
    expect(checkoutMessage("organizer_debt")).toBe("Tickets aren't on sale right now.");
    expect(checkoutMessage("sales_held")).toBe(
      "New tickets aren't on sale for this event right now. A ticket you already have is still valid.",
    );
  });
});

describe("hold keys", () => {
  it("reuses a pay key until the hold is dropped", () => {
    const bag = new Map<string, string>();
    const storage = {
      getItem: (key: string) => bag.get(key) ?? null,
      setItem: (key: string, value: string) => {
        bag.set(key, value);
      },
      removeItem: (key: string) => {
        bag.delete(key);
      },
    };
    bag.set(reserveStorageKey("event-1", "tier-1", 1), "reserve-1");
    bag.set("myticket-hold:harbour", "{}");
    const first = payAttemptKey(storage, "order-1", () => "pay-key-1234567890");
    const second = payAttemptKey(storage, "order-1", () => "other-key-1234567890");
    expect(second).toBe(first);
    dropHeldCheckout(storage, { slug: "harbour", eventId: "event-1", tierId: "tier-1", quantity: 1, orderId: "order-1" });
    expect(storage.getItem(reserveStorageKey("event-1", "tier-1", 1))).toBeNull();
    expect(storage.getItem(payStorageKey("order-1"))).toBeNull();
    expect(storage.getItem("myticket-hold:harbour")).toBeNull();
    const next = payAttemptKey(storage, "order-1", () => "fresh-key-1234567890");
    expect(next).toBe("fresh-key-1234567890");
  });
});
