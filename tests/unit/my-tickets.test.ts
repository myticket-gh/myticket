import { describe, expect, it } from "vitest";

import { formatCedis, quoteOrder } from "@/lib/fees/quote";
import {
  bookingFeeLabel,
  formatDetailWhen,
  formatListWhen,
  formatMonthHeading,
  formatOrderWhen,
  isPastOrder,
  paymentFeeLabel,
  readBuyerOrder,
  sampleList,
  sampleReceipt,
  shapeBuyerOrders,
  type BuyerOrderRow,
} from "@/lib/tickets/my-tickets";

describe("my tickets", () => {
  it("formats Accra times the way the frames write them", () => {
    expect(formatListWhen("2026-12-19T16:00:00.000Z")).toBe("SAT 19 DEC · 4 PM");
    expect(formatDetailWhen("2026-12-19T16:00:00.000Z")).toBe("Sat 19 Dec, 4 PM");
    expect(formatOrderWhen("2026-11-21T14:14:00.000Z")).toBe("Sat 21 Nov, 2:14 PM");
    expect(formatMonthHeading("2026-11-21T14:14:00.000Z")).toBe("NOVEMBER 2026");
  });

  it("matches the receipt and refund fee figures", () => {
    const paid = quoteOrder([{ unitPricePesewas: 12000, quantity: 2, admitsCount: 1 }]);
    expect(paid.ticketPesewas).toBe(24000);
    expect(paid.bookingFeePesewas).toBe(1740);
    expect(paid.paymentFeePesewas).toBe(512);
    expect(paid.buyerTotalPesewas).toBe(26252);
    expect(formatCedis(26252)).toBe("GH¢\u00a0262.52");

    const refund = quoteOrder([{ unitPricePesewas: 5000, quantity: 1, admitsCount: 1 }]);
    expect(refund.bookingFeePesewas + refund.paymentFeePesewas).toBe(558);
    expect(formatCedis(558)).toBe("GH¢\u00a05.58");
  });

  it("names the booking fee only when the stored fee matches the quote", () => {
    const row = { unitPricePesewas: 12000, quantity: 2, admitsCount: 1, bookingFeePesewas: 1740, lineCount: 1, ticketPesewas: 24000, paymentFeePesewas: 512 };
    expect(bookingFeeLabel(row)).toBe(`Booking fee (6% + ${formatCedis(150)} each)`);
    expect(paymentFeeLabel(row)).toBe("Payment fee (1.95%)");
    expect(bookingFeeLabel({ ...row, lineCount: 2 })).toBe("Booking fee");
    expect(bookingFeeLabel({ ...row, bookingFeePesewas: 10 })).toBe("Booking fee");
  });

  it("keeps a future paid ticket upcoming and a refunded one in the past", () => {
    const now = Date.parse("2026-12-01T12:00:00.000Z");
    const base: BuyerOrderRow = {
      reference: "ref-1",
      title: "Accra Sunset Sessions",
      venue: "Skybar 25",
      startsAt: "2026-12-19T16:00:00.000Z",
      endsAt: "2026-12-19T20:00:00.000Z",
      eventStatus: "published",
      orderStatus: "paid",
      outcome: null,
      quantity: 2,
      tierName: "General Admission",
      buyerTotalPesewas: 26252,
      ticketPesewas: 24000,
      bookingFeePesewas: 1740,
      paymentFeePesewas: 512,
      unitPricePesewas: 12000,
      admitsCount: 1,
      lineCount: 1,
      phoneLast4: "0142",
      channel: "momo",
      network: "mtn",
      paystackReference: "T284-91XK",
      organiser: "Kasa",
      paidAt: "2026-11-21T14:14:00.000Z",
      allVoided: false,
    };
    expect(isPastOrder(base, now)).toBe(false);
    expect(isPastOrder({ ...base, orderStatus: "refunded" }, now)).toBe(true);
    expect(isPastOrder({ ...base, allVoided: true }, now)).toBe(true);

    const hrefs = {
      upcoming: "/tickets",
      past: "/tickets/past",
      find: "/find",
      events: "/search",
      back: "/",
      open: (reference: string) => `/c/${reference}/ticket`,
      wallet: (reference: string) => `/c/${reference}/ticket`,
      receipt: (reference: string) => `/tickets/${reference}/receipt`,
    };
    const view = shapeBuyerOrders(
      [
        base,
        {
          ...base,
          reference: "ref-2",
          orderStatus: "refunded",
          outcome: "event_cancelled",
          title: "Highlife Thursdays",
          ticketPesewas: 5000,
          bookingFeePesewas: 450,
          paymentFeePesewas: 108,
        },
      ],
      now,
      hrefs,
      true,
    );
    expect(view.upcoming).toHaveLength(1);
    expect(view.upcoming[0]?.openLabel).toBe("Sunset Sessions");
    expect(view.upcoming[0]?.detailMeta).toContain("one QR per person");
    expect(view.past[0]?.cards[0]?.badge).toBe("refunded");
    expect(view.past[0]?.cards[0]?.refund?.headline).toBe("Event cancelled");
    expect(view.past[0]?.cards[0]?.refund?.fees).toContain("GH¢\u00a05.58");
  });

  it("uses the frame copy for the sample screens", () => {
    const list = sampleList("upcoming", true);
    expect(list.upcoming[0]?.listWhen).toBe("SAT 19 DEC · 4 PM");
    expect(list.upcoming[0]?.offline).toBe("ready");
    expect(list.upcoming[1]?.quantityLabel).toBe("1 × Free");
    expect(list.past[0]?.month).toBe("NOVEMBER 2026");
    expect(list.past[1]?.cards[0]?.receiptHref).toBeNull();
    expect(list.findHref).toBe("/find");
    const receipt = sampleReceipt(true);
    expect(receipt.orderLine).toContain("MT-2026-114382");
    expect(receipt.lines[0]?.label).toContain("GH¢\u00a0120.00");
    expect(receipt.lines[3]?.amount).toBe("GH¢\u00a0262.52");
    expect(receipt.meta[1]?.value).toBe("T284-91XK");
    expect(readBuyerOrder({ title: "Night" })).toBeNull();
  });
});
