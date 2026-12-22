import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

import { memoryStore } from "@/lib/checkout/memory";
import { markPaidFromVerify } from "@/lib/checkout/server";
import { issueTickets, resetIssuedTickets } from "@/lib/tickets/issue";

const issueTicketsMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/tickets/issue", async () => {
  const actual = await vi.importActual<typeof import("@/lib/tickets/issue")>("@/lib/tickets/issue");
  return {
    ...actual,
    issueTickets: (...args: Parameters<typeof actual.issueTickets>) => issueTicketsMock(...args),
  };
});

function localEnv() {
  vi.stubEnv("ENVIRONMENT", "local");
  vi.stubEnv("APP_ENV", "local");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("TICKET_KEY_ENCRYPTION_KID", "test");
  vi.stubEnv("TICKET_KEY_ENCRYPTION_KEYS", `test:${Buffer.alloc(32, 5).toString("base64url")}`);
}

async function openPaidOrder(key: string) {
  localEnv();
  const held = await memoryStore().createHold("e-highlife", "t-100", 1, key);
  expect(held.ok).toBe(true);
  if (!held.ok || typeof held.orderId !== "string") throw new Error("hold");
  const pay = memoryStore().createPayment({
    orderId: held.orderId,
    idempotencyKey: `${key}-pay`,
    channel: "momo",
    network: "mtn",
    name: "Ama Mensah",
    phone: "+233241110099",
    email: "ama@example.test",
  });
  expect(pay.ok).toBe(true);
  if (!pay.ok || !pay.reference || typeof pay.amountPesewas !== "number") throw new Error("pay");
  return { reference: pay.reference, amount: pay.amountPesewas, orderId: held.orderId };
}

describe("ticket issue recovery", () => {
  afterEach(() => {
    resetIssuedTickets();
    memoryStore().orders.length = 0;
    memoryStore().holds.length = 0;
    memoryStore().payments.length = 0;
    issueTicketsMock.mockReset();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("logs a ticket issue failure after mark_order_paid instead of swallowing it", async () => {
    const { reference, amount } = await openPaidOrder("issue-log-key-0001");
    issueTicketsMock.mockRejectedValue(new Error("ticket_issue_incomplete"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const marked = await markPaidFromVerify(reference, amount, "GHS");

    expect(marked.result).toBe("paid");
    expect(marked.ticketsIssued).toBe(false);
    const flat = logged.mock.calls.flat().map(String).join(" ");
    expect(flat).toContain("ticket issue failed");
    expect(flat).toContain("ticket_issue_incomplete");
    expect(flat).not.toContain("ABCD2345");
  });

  it("re-issues a paid order that still has no tickets", async () => {
    issueTicketsMock.mockImplementation(async (reference: string) => {
      const actual = await vi.importActual<typeof import("@/lib/tickets/issue")>("@/lib/tickets/issue");
      return actual.issueTickets(reference);
    });
    const { reference, amount, orderId } = await openPaidOrder("issue-retry-key-0001");
    memoryStore().markPaid(reference, amount, "GHS");
    const order = memoryStore().orders.find((item) => item.id === orderId);
    expect(order?.outcome).toBe("paid");

    const issued = await issueTickets(reference);
    expect(issued.tickets).toHaveLength(1);
    expect(order?.outcome).toBe("issued");
  });

  it("wires a bounded unissued-ticket recovery sweep into the minute worker", () => {
    const source = readFileSync("src/app/api/internal/minute-worker/route.ts", "utf8");
    expect(source).toContain("list_unissued_paid_refs");
    expect(source).toContain("issueTickets");
    expect(source).toMatch(/list_unissued_paid_refs[\s\S]*issueTickets/);
    expect(source).toContain("asSqlRpcOptional");
    expect(source).toContain("unissued ticket sweep failed");
  });
});
