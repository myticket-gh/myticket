"use client";

import { CheckoutPay, type CheckoutPayProps } from "@/components/checkout/CheckoutPay";
import { checkoutMessage, EXTEND_COPY, PAY_COPY } from "@/lib/checkout/copy";
import { quoteOrder } from "@/lib/fees/quote";
import type { CheckoutPreviewId, PayScreen } from "@/lib/checkout/pay-ui";
import { priceLines } from "@/lib/checkout/pay-ui";
import type { PublicEvent } from "@/lib/events/types";
import { ghanaWhen } from "@/lib/events/when";

function base(event: PublicEvent): CheckoutPayProps {
  const quote = quoteOrder([{ unitPricePesewas: 10000, quantity: 1, admitsCount: 1 }]);
  const when = ghanaWhen(event.startsAt);
  return {
    screen: "s04",
    eventTitle: event.title,
    whenLabel: when ? `${when.day}, ${when.time}` : "",
    tierLabel: "General × 1",
    totalPesewas: quote.buyerTotalPesewas,
    lines: priceLines(quote, false),
    couponCode: null,
    couponError: "",
    holdMs: 8 * 60 * 1000,
    canExtend: false,
    extendNote: "",
    name: "Ama Mensah",
    phone: "024 000 0000",
    email: "ama@example.test",
    method: "momo",
    network: "mtn",
    promptMs: 180_000,
    promptNote: "",
    submit: false,
  };
}

export function previewPayProps(id: CheckoutPreviewId, event: PublicEvent): CheckoutPayProps {
  const props = base(event);
  const screen: PayScreen = id;
  switch (id) {
    case "s04":
      return { ...props, screen };
    case "s04c":
      return { ...props, screen, couponCode: "SAVE", lines: null, totalPesewas: 5482, couponOpen: false };
    case "s04d":
      return { ...props, screen, couponOpen: true, coupon: "NOPE", couponError: checkoutMessage("wrong") };
    case "tw1":
      return { ...props, screen, holdMs: 90_000, canExtend: true };
    case "tw1-nomore":
      return { ...props, screen, holdMs: 90_000, canExtend: false, extendNote: EXTEND_COPY.already_extended };
    case "tw2":
      return { ...props, screen, holdMs: 0 };
    case "s04x":
      return { ...props, screen, blockedMessage: checkoutMessage("sales_cap") };
    case "s04h":
      return { ...props, screen, blockedMessage: checkoutMessage("sales_held") };
    case "s04-debt":
      return { ...props, screen, blockedMessage: checkoutMessage("organizer_debt") };
    case "nw2":
      return { ...props, screen, banner: PAY_COPY.networkDown, bannerOffline: true };
    case "n07":
      return { ...props, screen };
    case "s05":
      return { ...props, screen, promptMs: 154_000 };
    case "s05c":
      return { ...props, screen, promptMs: 0, holdAlsoEnded: true };
    case "s05g":
      return { ...props, screen };
    case "s05b":
      return { ...props, screen };
    case "s05-timeout":
      return { ...props, screen };
    case "s05-offline":
      return { ...props, screen };
    case "s05-otp":
      return { ...props, screen };
    case "s05-other":
      return { ...props, screen };
    case "n10":
      return { ...props, screen };
    case "m4z":
      return { ...props, screen, couponCode: "FREE", lines: null, totalPesewas: 0 };
    case "wo1":
      return { ...props, screen, promptMs: 3_600_000 };
    case "wo2":
      return { ...props, screen };
    default: {
      const unreachable: never = id;
      return unreachable;
    }
  }
}

export function PreviewPay({ id, event }: { id: CheckoutPreviewId; event: PublicEvent }) {
  return <CheckoutPay {...previewPayProps(id, event)} />;
}
