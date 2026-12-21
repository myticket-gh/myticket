import { eventIcsHref } from "@/lib/events/calendar";
import { formatCedis, grossUpPaymentFee, quoteOrder } from "@/lib/fees/quote";

/** Poster colours sampled from the approved light frames. */
export type PosterTone = "ink" | "forest" | "gold" | "ash";

export type UpcomingCard = {
  id: string;
  reference: string;
  title: string;
  listWhen: string;
  venue: string;
  quantityLabel: string;
  quantityTone: "ink" | "free";
  detailWhen: string;
  detailPlace: string;
  detailMeta: string;
  poster: PosterTone;
  posterLabel: string;
  heroLabel: string;
  offline: "ready" | "open";
  openLabel: string;
  openHref: string;
  walletHref: string;
  transferred?: { label: string; note: string } | null;
};

export type PastBadge = "attended" | "refunded" | "cancelled";

export type PastCard = {
  id: string;
  reference: string;
  title: string;
  weekday: string;
  day: string;
  detail: string;
  badge: PastBadge;
  paid: { amount: string; method: string } | null;
  refund: { headline: string; price: string; fees: string } | null;
  receiptHref: string | null;
};

export type PastGroup = { month: string; cards: PastCard[] };

export type TicketListView = {
  mode: "upcoming" | "past" | "empty" | "loading";
  upcoming: UpcomingCard[];
  past: PastGroup[];
  upcomingHref: string;
  pastHref: string;
  findHref: string;
  eventsHref: string;
  backHref: string;
  live: boolean;
  listOnly?: boolean;
};

export type ReceiptLine = { label: string; amount: string; strong?: boolean };

export type ReceiptView = {
  backHref: string;
  pdfHref: string;
  orderLine: string;
  title: string;
  detail: string;
  poster: PosterTone;
  lines: ReceiptLine[];
  meta: Array<{ label: string; value: string }>;
  note: string;
};

export type CancelView = {
  reference: string;
  title: string;
  whenLine: string;
  poster: PosterTone;
  posterLabel: string;
  qrSvg: string;
  calendarHref: string;
  shareUrl: string;
  keepHref: string;
  backHref: string;
  live: boolean;
  error: boolean;
};

export type BuyerOrderRow = {
  reference: string;
  title: string;
  venue: string;
  startsAt: string | null;
  endsAt: string | null;
  eventStatus: string;
  orderStatus: string;
  outcome: string | null;
  quantity: number;
  tierName: string;
  buyerTotalPesewas: number;
  ticketPesewas: number;
  bookingFeePesewas: number;
  paymentFeePesewas: number;
  unitPricePesewas: number;
  admitsCount: number;
  lineCount: number;
  phoneLast4: string | null;
  channel: string | null;
  network: string | null;
  paystackReference: string | null;
  organiser: string;
  paidAt: string | null;
  allVoided: boolean;
};

const PREVIEW_IDS = ["a6", "a7", "es1", "sk3", "rc1", "b7"] as const;
export type MyTicketsPreviewId = (typeof PREVIEW_IDS)[number];

export function myTicketsPreviewId(state: string): MyTicketsPreviewId | null {
  for (const id of PREVIEW_IDS) {
    if (id === state) return id;
  }
  return null;
}

const ACCRA = "Africa/Accra";

type WhenParts = {
  weekday: string;
  day: string;
  month: string;
  year: string;
  hour: string;
  minute: string;
  period: string;
};

export function accraParts(iso: string): WhenParts {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: ACCRA,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  const map: Record<string, string> = {};
  for (const part of fmt.formatToParts(new Date(iso))) {
    if (part.type !== "literal") map[part.type] = part.value;
  }
  return {
    weekday: map.weekday ?? "",
    day: map.day ?? "",
    month: map.month ?? "",
    year: map.year ?? "",
    hour: map.hour ?? "",
    minute: map.minute ?? "00",
    period: (map.dayPeriod ?? "").toUpperCase(),
  };
}

function clock(parts: WhenParts, keepMinutes: boolean): string {
  const time = keepMinutes || parts.minute !== "00" ? `${parts.hour}:${parts.minute}` : parts.hour;
  return `${time} ${parts.period}`;
}

/** SAT 19 DEC · 4 PM. Minutes appear only when they are not :00. */
export function formatListWhen(iso: string): string {
  const parts = accraParts(iso);
  return `${parts.weekday.toUpperCase()} ${parts.day} ${parts.month.toUpperCase()} · ${clock(parts, false)}`;
}

/** Sat 19 Dec, 4 PM */
export function formatDetailWhen(iso: string): string {
  const parts = accraParts(iso);
  return `${parts.weekday} ${parts.day} ${parts.month}, ${clock(parts, false)}`;
}

/** Sat 21 Nov, 2:14 PM */
export function formatOrderWhen(iso: string): string {
  const parts = accraParts(iso);
  return `${parts.weekday} ${parts.day} ${parts.month}, ${clock(parts, true)}`;
}

export function formatMonthHeading(iso: string): string {
  const label = new Intl.DateTimeFormat("en-GB", {
    timeZone: ACCRA,
    month: "long",
    year: "numeric",
  }).format(new Date(iso));
  return label.toUpperCase();
}

export function formatWeekdayDay(iso: string): { weekday: string; day: string } {
  const parts = accraParts(iso);
  return { weekday: parts.weekday.toUpperCase(), day: parts.day };
}

export function isPastOrder(row: Pick<BuyerOrderRow, "startsAt" | "endsAt" | "eventStatus" | "orderStatus" | "allVoided">, now: number): boolean {
  if (row.orderStatus === "refunded" || row.allVoided) return true;
  if (row.eventStatus === "ended" || row.eventStatus === "cancelled") return true;
  const end = row.endsAt ?? row.startsAt;
  if (end && new Date(end).getTime() <= now) return true;
  return false;
}

export function bookingFeeLabel(row: Pick<BuyerOrderRow, "unitPricePesewas" | "quantity" | "admitsCount" | "bookingFeePesewas" | "lineCount">): string {
  if (row.lineCount !== 1 || row.quantity < 1 || row.admitsCount < 1 || row.unitPricePesewas < 1) return "Booking fee";
  const quote = quoteOrder([
    { unitPricePesewas: row.unitPricePesewas, quantity: row.quantity, admitsCount: row.admitsCount },
  ]);
  if (quote.bookingFeePesewas !== row.bookingFeePesewas) return "Booking fee";
  return `Booking fee (6% + ${formatCedis(150)} each)`;
}

export function paymentFeeLabel(row: Pick<BuyerOrderRow, "ticketPesewas" | "bookingFeePesewas" | "paymentFeePesewas">): string {
  const subtotal = row.ticketPesewas + row.bookingFeePesewas;
  if (subtotal < 0) return "Payment fee";
  const expected = grossUpPaymentFee(subtotal) - subtotal;
  if (expected !== row.paymentFeePesewas) return "Payment fee";
  return "Payment fee (1.95%)";
}

export function posterToneFor(title: string): PosterTone {
  const tones: PosterTone[] = ["ink", "forest", "gold"];
  let total = 0;
  for (const char of title) total += char.charCodeAt(0);
  const tone = tones[total % tones.length];
  if (tone) return tone;
  return "ink";
}

export function posterLabelFor(title: string): string {
  const words = title.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const text = (words.slice(0, 2).join(" ") || title).toUpperCase();
  return text.length > 14 ? text.slice(0, 14) : text;
}

export function openLabelFor(title: string): string {
  const short = title.replace(/^Accra\s+/i, "");
  return short.length > 32 ? `${short.slice(0, 31).trimEnd()}…` : short;
}

function methodLabel(row: BuyerOrderRow, full: boolean): string {
  const tail = row.phoneLast4 ? ` •• ${row.phoneLast4}` : "";
  const channel = (row.channel ?? "").toLowerCase();
  const network = (row.network ?? "").toLowerCase();
  if (channel === "momo") {
    const brand = full && network === "mtn" ? "MTN MoMo" : "MoMo";
    return `${brand}${tail}`;
  }
  if (channel === "card") return `Card${tail}`;
  return row.phoneLast4 ? `•••• ${row.phoneLast4}` : "Paid";
}

export type TicketHrefs = {
  upcoming: string;
  past: string;
  find: string;
  events: string;
  back: string;
  open: (reference: string) => string;
  wallet: (reference: string) => string;
  receipt: (reference: string) => string;
};

function quantityLabel(row: BuyerOrderRow): string {
  const name = row.tierName || "Ticket";
  if (row.lineCount > 1) return `${row.quantity} tickets`;
  if (row.buyerTotalPesewas === 0) return `${Math.max(row.quantity, 1)} × Free`;
  return `${Math.max(row.quantity, 1)} × ${name}`;
}

export function shapeBuyerOrders(rows: BuyerOrderRow[], now: number, hrefs: TicketHrefs, live: boolean): TicketListView {
  const upcoming: UpcomingCard[] = [];
  const pastCards: Array<PastCard & { month: string; at: number }> = [];

  for (const row of rows) {
    const when = row.startsAt ?? row.paidAt;
    const listWhen = when ? formatListWhen(when) : "";
    const detailWhen = when ? formatDetailWhen(when) : "";
    const qty = quantityLabel(row);
    if (!isPastOrder(row, now)) {
      upcoming.push({
        id: row.reference,
        reference: row.reference,
        title: row.title,
        listWhen,
        venue: row.venue,
        quantityLabel: qty,
        quantityTone: row.buyerTotalPesewas === 0 ? "free" : "ink",
        detailWhen,
        detailPlace: row.venue,
        detailMeta: row.quantity > 1 ? `${qty} · one QR per person` : qty,
        poster: posterToneFor(row.title),
        posterLabel: posterLabelFor(row.title),
        heroLabel: row.title.toUpperCase(),
        offline: "open",
        openLabel: openLabelFor(row.title),
        openHref: hrefs.open(row.reference),
        walletHref: hrefs.wallet(row.reference),
      });
      continue;
    }

    const stamp = formatWeekdayDay(when ?? new Date(now).toISOString());
    const refunded = row.orderStatus === "refunded";
    const badge: PastBadge = refunded ? "refunded" : row.allVoided ? "cancelled" : "attended";
    const fees = row.bookingFeePesewas + row.paymentFeePesewas;
    pastCards.push({
      id: row.reference,
      reference: row.reference,
      title: row.title,
      weekday: stamp.weekday,
      day: stamp.day,
      detail: `${qty} · ${row.venue}`,
      badge,
      paid: !refunded && row.buyerTotalPesewas > 0 ? { amount: formatCedis(row.buyerTotalPesewas), method: methodLabel(row, false) } : null,
      refund: refunded
        ? {
            headline: row.outcome === "event_cancelled" ? "Event cancelled" : "Refunded",
            price: formatCedis(row.ticketPesewas),
            fees: `Fees (${formatCedis(fees)}) are non-refundable.`,
          }
        : null,
      receiptHref: row.buyerTotalPesewas > 0 ? hrefs.receipt(row.reference) : null,
      month: when ? formatMonthHeading(when) : "",
      at: when ? new Date(when).getTime() : 0,
    });
  }

  pastCards.sort((a, b) => b.at - a.at);
  const past: PastGroup[] = [];
  for (const card of pastCards) {
    const last = past[past.length - 1];
    if (!last || last.month !== card.month) past.push({ month: card.month, cards: [card] });
    else last.cards.push(card);
  }

  return {
    mode: upcoming.length === 0 && past.length === 0 ? "empty" : "upcoming",
    upcoming,
    past,
    upcomingHref: hrefs.upcoming,
    pastHref: hrefs.past,
    findHref: hrefs.find,
    eventsHref: hrefs.events,
    backHref: hrefs.back,
    live,
  };
}

export function receiptFromOrder(row: BuyerOrderRow, backHref: string): ReceiptView {
  const when = row.paidAt ?? row.startsAt;
  const unit = row.lineCount === 1 ? row.unitPricePesewas : 0;
  const ticketLabel =
    row.lineCount === 1 && unit > 0
      ? `${row.quantity} × ${row.tierName} @ ${formatCedis(unit)}`
      : "Tickets";
  const ticketAmount = formatCedis(row.lineCount === 1 && unit > 0 ? unit * row.quantity : row.ticketPesewas);
  return {
    backHref,
    pdfHref: `/tickets/${encodeURIComponent(row.reference)}/receipt/pdf`,
    orderLine: `Order ${row.reference}${when ? ` · ${formatOrderWhen(when)}` : ""}`,
    title: row.title,
    detail: `${quantityLabel(row)} · ${row.venue}`,
    poster: posterToneFor(row.title),
    lines: [
      { label: ticketLabel, amount: ticketAmount },
      { label: bookingFeeLabel(row), amount: formatCedis(row.bookingFeePesewas) },
      { label: paymentFeeLabel(row), amount: formatCedis(row.paymentFeePesewas) },
      { label: "Total paid", amount: formatCedis(row.buyerTotalPesewas), strong: true },
    ],
    meta: [
      { label: "Paid with", value: methodLabel(row, true) },
      { label: "Paystack ref", value: row.paystackReference || row.reference },
      { label: "Organiser", value: row.organiser || "Organiser" },
    ],
    note: "Fees are non-refundable. Keep this receipt for your records.",
  };
}

function previewHrefs(preview: boolean): { upcoming: string; past: string; open: string; wallet: string; receipt: string } {
  if (preview) {
    return {
      upcoming: "/preview/g1/a6",
      past: "/preview/g1/a7",
      open: "/preview/g1/s07",
      wallet: "/preview/g1/s07",
      receipt: "/preview/g1/rc1",
    };
  }
  return {
    upcoming: "/tickets",
    past: "/tickets/past",
    open: "/c/sunset_sessions/ticket",
    wallet: "/c/sunset_sessions/ticket",
    receipt: "/tickets/k8Rz2QvX7m/receipt",
  };
}

export function sampleList(mode: TicketListView["mode"], preview: boolean): TicketListView {
  const hrefs = previewHrefs(preview);
  const upcoming: UpcomingCard[] = [
    {
      id: "sunset",
      reference: "sunset_sessions",
      title: "Accra Sunset Sessions",
      listWhen: "SAT 19 DEC · 4 PM",
      venue: "Skybar 25, Cantonments",
      quantityLabel: "2 × General Admission",
      quantityTone: "ink",
      detailWhen: "Sat 19 Dec, 4 PM",
      detailPlace: "Skybar 25, Cantonments",
      detailMeta: "2 × General Admission · one QR per person",
      poster: "ink",
      posterLabel: "SUN\nSET",
      heroLabel: "ACCRA SUNSET\nSESSIONS",
      offline: "ready",
      openLabel: "Sunset Sessions",
      openHref: hrefs.open,
      walletHref: hrefs.wallet,
    },
    {
      id: "carols",
      reference: "free_carols",
      title: "Carols by Candlelight",
      listWhen: "SUN 20 DEC · 6 PM",
      venue: "Ridge Church",
      quantityLabel: "1 × Free",
      quantityTone: "free",
      detailWhen: "Sun 20 Dec, 6 PM",
      detailPlace: "Ridge Church",
      detailMeta: "1 × Free",
      poster: "forest",
      posterLabel: "CAROLS",
      heroLabel: "CAROLS BY\nCANDLELIGHT",
      offline: "open",
      openLabel: "Carols by Candlelight",
      openHref: preview ? "/preview/g1/s07" : "/c/free_carols/ticket",
      walletHref: preview ? "/preview/g1/s07" : "/c/free_carols/ticket",
    },
  ];
  const past: PastGroup[] = [
    {
      month: "NOVEMBER 2026",
      cards: [
        {
          id: "laugh",
          reference: "k8Rz2QvX7m",
          title: "Laugh Out Loud Accra",
          weekday: "SAT",
          day: "21",
          detail: "2 × Regular · National Theatre",
          badge: "attended",
          paid: { amount: formatCedis(26252), method: "MoMo •• 0142" },
          refund: null,
          receiptHref: hrefs.receipt,
        },
        {
          id: "highlife",
          reference: "highlife",
          title: "Highlife Thursdays",
          weekday: "FRI",
          day: "7",
          detail: "1 × Standard · +233 Jazz Bar",
          badge: "refunded",
          paid: null,
          refund: {
            headline: "Event cancelled",
            price: formatCedis(5000),
            fees: `Fees (${formatCedis(558)}) are non-refundable.`,
          },
          receiptHref: hrefs.receipt,
        },
      ],
    },
    {
      month: "OCTOBER 2026",
      cards: [
        {
          id: "tema",
          reference: "tema_fair",
          title: "Tema Food & Wine Fair",
          weekday: "SUN",
          day: "12",
          detail: "1 × Free · Community 1",
          badge: "attended",
          paid: null,
          refund: null,
          receiptHref: null,
        },
      ],
    },
  ];
  return {
    mode,
    upcoming: mode === "empty" || mode === "loading" ? [] : upcoming,
    past: mode === "empty" || mode === "loading" ? [] : past,
    upcomingHref: hrefs.upcoming,
    pastHref: hrefs.past,
    findHref: "/find",
    eventsHref: "/search",
    backHref: mode === "past" ? hrefs.upcoming : "/",
    live: !preview,
  };
}

export function sampleTransferredList(preview: boolean): TicketListView {
  const view = sampleList("upcoming", preview);
  const sunset = view.upcoming[0];
  const rest = view.upcoming.slice(1);
  return {
    ...view,
    listOnly: true,
    live: !preview,
    backHref: preview ? "/preview/g1/a6" : "/tickets",
    upcoming: sunset
      ? [
          {
            ...sunset,
            poster: "ash",
            posterLabel: "SUN\nSET",
            transferred: {
              label: "Transferred",
              note: "Sent to Kofi Darko on 28 Nov. Your QR no longer works.",
            },
          },
          ...rest,
        ]
      : view.upcoming,
  };
}

export function sampleReceipt(preview: boolean): ReceiptView {
  const back = preview ? "/preview/g1/a7" : "/tickets/past";
  const pdf = preview ? "/preview/g1/rc1" : "/tickets/k8Rz2QvX7m/receipt/pdf";
  return {
    backHref: back,
    pdfHref: pdf,
    orderLine: `Order MT-2026-114382 · ${formatOrderWhen("2026-11-21T14:14:00.000Z")}`,
    title: "Laugh Out Loud Accra",
    detail: "2 × Regular · National Theatre",
    poster: "gold",
    lines: [
      { label: `2 × Regular @ ${formatCedis(12000)}`, amount: formatCedis(24000) },
      { label: bookingFeeLabel({ unitPricePesewas: 12000, quantity: 2, admitsCount: 1, bookingFeePesewas: 1740, lineCount: 1 }), amount: formatCedis(1740) },
      { label: paymentFeeLabel({ ticketPesewas: 24000, bookingFeePesewas: 1740, paymentFeePesewas: 512 }), amount: formatCedis(512) },
      { label: "Total paid", amount: formatCedis(26252), strong: true },
    ],
    meta: [
      { label: "Paid with", value: "MTN MoMo •• 0142" },
      { label: "Paystack ref", value: "T284-91XK" },
      { label: "Organiser", value: "Laugh Out Loud Ltd" },
    ],
    note: "Fees are non-refundable. Keep this receipt for your records.",
  };
}

export function sampleCancel(preview: boolean, qrSvg: string): CancelView {
  const ticket = preview ? "/preview/g1/b7" : "/c/free_carols/ticket";
  return {
    reference: "free_carols",
    title: "Carols by Candlelight",
    whenLine: "Sun 20 Dec, 6 PM · Ridge Church",
    poster: "forest",
    posterLabel: "CAROLS BY\nCANDLELIGHT",
    qrSvg,
    calendarHref: eventIcsHref({
      title: "Carols by Candlelight",
      startsAt: "2026-12-20T18:00:00.000Z",
      endsAt: "2026-12-20T21:00:00.000Z",
      venue: "Ridge Church",
    }),
    shareUrl: ticket,
    keepHref: ticket,
    backHref: preview ? "/preview/g1/a6" : ticket,
    live: !preview,
    error: false,
  };
}

export function readBuyerOrder(value: unknown): BuyerOrderRow | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const reference = typeof row.reference === "string" ? row.reference : "";
  const title = typeof row.title === "string" ? row.title : "";
  if (!reference || !title) return null;
  const num = (key: string) => (typeof row[key] === "number" && Number.isFinite(row[key]) ? Math.round(row[key] as number) : 0);
  return {
    reference,
    title,
    venue: typeof row.venue === "string" ? row.venue : "",
    startsAt: typeof row.starts_at === "string" ? row.starts_at : null,
    endsAt: typeof row.ends_at === "string" ? row.ends_at : null,
    eventStatus: typeof row.event_status === "string" ? row.event_status : "",
    orderStatus: typeof row.order_status === "string" ? row.order_status : "",
    outcome: typeof row.outcome === "string" ? row.outcome : null,
    quantity: num("quantity"),
    tierName: typeof row.tier_name === "string" ? row.tier_name : "Ticket",
    buyerTotalPesewas: num("buyer_total_pesewas"),
    ticketPesewas: num("ticket_pesewas"),
    bookingFeePesewas: num("booking_fee_pesewas"),
    paymentFeePesewas: num("payment_fee_pesewas"),
    unitPricePesewas: num("unit_price_pesewas"),
    admitsCount: Math.max(num("admits_count"), 1),
    lineCount: Math.max(num("line_count"), 1),
    phoneLast4: typeof row.phone_last4 === "string" ? row.phone_last4 : null,
    channel: typeof row.channel === "string" ? row.channel : null,
    network: typeof row.network === "string" ? row.network : null,
    paystackReference: typeof row.paystack_reference === "string" ? row.paystack_reference : null,
    organiser: typeof row.organiser === "string" ? row.organiser : "",
    paidAt: typeof row.paid_at === "string" ? row.paid_at : null,
    allVoided: row.all_voided === true,
  };
}
