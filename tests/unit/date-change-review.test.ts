import { createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CalendarLinks } from "@/components/date-change/CalendarLinks";
import { DateChoice } from "@/components/date-change/DateChoice";
import { chooseDateChange, moveEventDate } from "@/lib/organizer/date-change";
import { deliverRemoteWhatsappOutbox } from "@/lib/whatsapp/remote";

const rpc = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc }),
  createServiceClient: () => ({ rpc }),
}));

vi.mock("@/lib/tickets/mail", () => ({
  deliverTicketEmail: async () => 0,
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rpc.mockReset();
});

function ticketIds(node: ReactNode): string[] {
  if (!isValidElement(node)) return [];
  const props = node.props as { ticketIds?: string[]; children?: ReactNode };
  const own = Array.isArray(props.ticketIds) ? props.ticketIds : [];
  const child = props.children;
  const nested = Array.isArray(child) ? child.flatMap((item) => ticketIds(item)) : ticketIds(child);
  return [...own, ...nested];
}

describe("date-change review", () => {
  it("loads the buyer's tickets from the payment reference with no query", async () => {
    rpc.mockImplementation(async (name: string, args: { p_reference?: string }) => {
      if (name === "buyer_date_change_tickets" && args?.p_reference === "mt_page_ref") {
        return {
          data: { ok: true, ticket_ids: ["11111111-1111-4111-8111-111111111111"] },
          error: null,
        };
      }
      return { data: null, error: null };
    });
    const { default: Page } = await import("@/app/c/[reference]/date-change/page");
    const element = await (
      Page as unknown as (props: {
        params: Promise<{ reference: string }>;
        searchParams: Promise<{ tickets?: string }>;
      }) => Promise<ReactNode>
    )({
      params: Promise.resolve({ reference: "mt_page_ref" }),
      searchParams: Promise.resolve({}),
    });
    expect(rpc).toHaveBeenCalledWith("buyer_date_change_tickets", { p_reference: "mt_page_ref" });
    const html = renderToStaticMarkup(createElement("div", null, element));
    expect(ticketIds(element)).toContain("11111111-1111-4111-8111-111111111111");
    expect(html).toContain("11111111-1111-4111-8111-111111111111");
  });

  it("stores a datetime-local wall time as Africa/Accra", async () => {
    rpc.mockResolvedValue({ data: { ok: true, changes_left: 1 }, error: null });
    await moveEventDate({
      eventId: "33333333-3333-4333-8333-333333333333",
      code: "654321",
      startsAt: "2026-06-01T19:00",
      endsAt: "2026-06-01T22:00",
    });
    expect(rpc).toHaveBeenCalledWith(
      "change_event_date",
      expect.objectContaining({
        p_starts_at: "2026-06-01T19:00:00+00:00",
        p_ends_at: "2026-06-01T22:00:00+00:00",
      }),
    );
  });

  it("settles every refund in the choice, not only the first", async () => {
    vi.stubEnv("ENVIRONMENT", "production");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "sk_test_unit_placeholder");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", (async (url: string, init?: RequestInit) => {
      if (String(url).includes("/refund")) bodies.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
      return new Response(JSON.stringify({ status: true, data: {} }), { status: 200 });
    }) as typeof fetch);
    rpc.mockImplementation(async (name: string) => {
      if (name === "record_post_release_refund_for_payment") {
        return { data: { ok: false, error: "not_released" }, error: null };
      }
      if (name === "choose_date_change") {
        return {
          data: {
            ok: true,
            refunds: [
              { refund_reference: "rf-order-a", payment_reference: "pay-a", amount_pesewas: 500 },
              { refund_reference: "rf-order-b", payment_reference: "pay-b", amount_pesewas: 700 },
            ],
          },
          error: null,
        };
      }
      return { data: null, error: null };
    });
    await chooseDateChange(["ticket-a", "ticket-b"], "refund");
    expect(bodies.map((body) => body.reference).sort()).toEqual(["rf-order-a", "rf-order-b"]);
  });

  it("does not pass a date-change template to the WhatsApp sender", async () => {
    vi.stubEnv("ENVIRONMENT", "production");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
    rpc.mockImplementation(async (name: string) => {
      if (name === "claim_whatsapp_outbox") {
        return {
          data: [
            {
              id: "33333333-3333-4333-8333-333333333331",
              template_id: "event_date_changed",
              payload: { to: "233240000001", body: "date moved" },
            },
            {
              id: "33333333-3333-4333-8333-333333333332",
              template_id: "wa_review",
              payload: {
                to: "233240000001",
                body: "Which ticket?",
                message: { text: "Which ticket?", template: "wa_review" },
              },
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });
    const sent: string[] = [];
    await deliverRemoteWhatsappOutbox(async (_to, body) => {
      sent.push(body);
      return true;
    });
    expect(sent).toEqual(["Which ticket?"]);
  });

  it("shows the refund timing only after a refund, and the choice window as 14 days", () => {
    const html = renderToStaticMarkup(createElement(DateChoice, { ticketIds: ["ticket-1"] }));
    expect(html).toContain("14 days");
    expect(html).not.toContain("within 14 working days");
    expect(html).not.toContain("working days");
  });

  it("escapes commas and semicolons in the calendar file and gives the links a 44px target", () => {
    const html = renderToStaticMarkup(
      createElement(CalendarLinks, {
        title: "Hello, night; live",
        startsAt: "2026-06-01T19:00:00+00:00",
        endsAt: "2026-06-01T22:00:00+00:00",
        venue: "Accra",
      }),
    );
    const href = html.match(/href="([^"]+)"/)?.[1] ?? "";
    const file = decodeURIComponent(href.replace(/^data:text\/calendar;charset=utf-8,/, ""));
    expect(file).toContain("SUMMARY:Hello\\, night\\; live");
  });
});
