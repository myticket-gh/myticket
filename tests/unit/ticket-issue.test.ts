import { afterEach, describe, expect, it, vi } from "vitest";

import { memoryStore } from "@/lib/checkout/memory";
import { issueTickets, resetIssuedTickets } from "@/lib/tickets/issue";
import { ticketEmails } from "@/lib/tickets/mail";

function crewEvent() {
  memoryStore().events.push({
    id: "e-crew-free",
    slug: "example-crew-free",
    title: "Example: Crew Night",
    venue: "Example Yard, Accra",
    description: "Example crew claim.",
    startsAt: "2027-06-01T16:00:00.000Z",
    endsAt: "2027-06-01T20:00:00.000Z",
    hostName: "Example Collective",
    posterUrl: "/posters/example-poster.svg",
    isExample: true,
    status: "published",
    visibility: "public",
    organizerId: "org-example",
    tiers: [{ id: "t-crew-free", name: "Crew of 4", pricePesewas: 0, admitsCount: 4, quantity: 10, remaining: 10 }],
  });
}

describe("ticket issue", () => {
  afterEach(() => {
    resetIssuedTickets();
    vi.unstubAllEnvs();
  });

  it("issues one row per person and does not issue again", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KID", "test");
    vi.stubEnv("TICKET_KEY_ENCRYPTION_KEYS", `test:${Buffer.alloc(32, 5).toString("base64url")}`);
    crewEvent();
    const claimed = await memoryStore().freeClaim({
      eventId: "e-crew-free",
      tierId: "t-crew-free",
      quantity: 1,
      name: "Ama Mensah",
      phone: "+233241110000",
      key: "crew-issue-key-0001",
    });
    expect(claimed.ok).toBe(true);
    if (!claimed.ok) return;
    const order = memoryStore().orders.find((item) => item.id === claimed.orderId);
    expect(order).toBeTruthy();
    if (order) order.email = "ama@example.test";
    const reference = `free_${claimed.orderId}`;

    const first = await issueTickets(reference);
    const second = await issueTickets(reference);
    expect(first.tickets).toHaveLength(4);
    expect(second.replay).toBe(true);
    expect(second.tickets.map((ticket) => ticket.token)).toEqual(first.tickets.map((ticket) => ticket.token));
    expect(first.tickets[0]?.holderName).toBe("Ama Mensah");
    expect(first.tickets[1]?.holderName).toBe("Guest of Ama Mensah");
    expect(first.tickets.every((ticket) => ticket.backupCode.length === 8)).toBe(true);
    expect(ticketEmails().filter((email) => email.orderId === claimed.orderId)).toHaveLength(1);
    const body = ticketEmails().find((email) => email.orderId === claimed.orderId)?.text ?? "";
    expect(body).toContain("Open your ticket once");
    expect(body).toContain(first.tickets[0]?.backupCode ?? "missing");
    expect(body).not.toMatch(/Add to (Apple|Google) Wallet/);
    expect(body).not.toContain("data:image");
  });

  it("does not issue a ticket before the order is paid", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    await expect(issueTickets("mt_not_a_real_order_at_all")).rejects.toThrow(/ticket_order_missing/);
  });
});
