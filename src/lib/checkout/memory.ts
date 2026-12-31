import { freeTicketRedemptionFits } from "@/lib/checkout/free-allowance";
import { quoteOrder, type FeeQuote } from "@/lib/fees/quote";
import { loadExampleEvents } from "@/lib/events/home";
import type { PublicEvent, PublicTier, SalesSummary } from "@/lib/events/types";
import { appEnvironment } from "@/lib/runtime-env";

import { checkoutMessage } from "./copy";

type Tier = PublicTier & { quantity: number };
type Hold = {
  id: string;
  orderId: string;
  eventId: string;
  tierId: string;
  quantity: number;
  expiresAt: number;
  status: "active" | "expired" | "converted";
  extended: number;
  key: string;
};
type Order = {
  id: string;
  eventId: string;
  organizerId: string;
  holdId: string;
  status: string;
  name?: string;
  phone?: string;
  email?: string;
  ticketPesewas: number;
  bookingFeePesewas: number;
  paymentFeePesewas: number;
  buyerTotalPesewas: number;
  facePesewas: number;
  coupon?: string;
  outcome?: string;
  createdAt: number;
  key?: string;
  tierId: string;
  quantity: number;
  admitsCount: number;
  unitPrice: number;
};
type Payment = {
  reference: string;
  orderId: string;
  amountPesewas: number;
  currency: string;
  status: string;
  channel: string;
  idempotencyKey: string;
  result?: string;
  authorizationUrl?: string;
};
type Coupon = {
  eventId: string;
  code: string;
  kind: "percent" | "fixed";
  percentOff?: number;
  amountOffPesewas?: number;
  maxUses?: number;
  uses: number;
  expiresAt?: number;
  active: boolean;
};

export type MemoryEvent = {
  id: string;
  slug: string;
  title: string;
  venue: string;
  description: string;
  startsAt: string;
  endsAt: string;
  hostName: string;
  posterUrl: string;
  isExample: boolean;
  status: "draft" | "published" | "ended" | "cancelled";
  visibility: "public" | "private";
  privateKey?: string;
  organizerId: string;
  whatsappSales?: boolean;
  fixedQr?: boolean;
  salesPaused?: boolean;
  tiers: Tier[];
};

const POSTER = "/posters/example-poster.svg";
const HOST = "Accra Collective";

function shownTimes(event: MemoryEvent, now = new Date()): { startsAt: string; endsAt: string } {
  const linked = loadExampleEvents(now).find((item) => item.href === `/e/${event.slug}`);
  if (!linked) return { startsAt: event.startsAt, endsAt: event.endsAt };
  const start = new Date(linked.startsAt);
  const duration = new Date(event.endsAt).getTime() - new Date(event.startsAt).getTime();
  return { startsAt: start.toISOString(), endsAt: new Date(start.getTime() + duration).toISOString() };
}

function seedEvents(): MemoryEvent[] {
  return [
    {
      id: "e-highlife",
      slug: "example-highlife",
      title: "Highlife Night",
      venue: "Pavilion, Accra",
      description: "An evening of live highlife in Accra.",
      startsAt: "2027-03-20T19:00:00.000Z",
      endsAt: "2027-03-20T23:00:00.000Z",
      hostName: HOST,
      posterUrl: "/home/posters/p17.jpg",
      isExample: true,
      status: "published",
      visibility: "public",
      organizerId: "org-example",
      tiers: [
        { id: "t-100", name: "General", pricePesewas: 10000, admitsCount: 1, quantity: 80, remaining: 80 },
        { id: "t-250", name: "Regular", pricePesewas: 25000, admitsCount: 1, quantity: 40, remaining: 40 },
        { id: "t-crew", name: "Crew of 4", pricePesewas: 90000, admitsCount: 4, quantity: 10, remaining: 10 },
      ],
    },
    {
      id: "e-free",
      slug: "example-listening",
      title: "Free Listening Session",
      venue: "Yard, Accra",
      description: "An afternoon listening session.",
      startsAt: "2027-04-04T16:00:00.000Z",
      endsAt: "2027-04-04T18:00:00.000Z",
      hostName: HOST,
      posterUrl: "/home/posters/p18.jpg",
      isExample: true,
      status: "published",
      visibility: "public",
      organizerId: "org-example",
      tiers: [{ id: "t-free", name: "Free entry", pricePesewas: 0, admitsCount: 1, quantity: 100, remaining: 100 }],
    },
    {
      id: "e-ended",
      slug: "example-ended",
      title: "Tech Meetup Accra: Building for Mobile Money",
      venue: "Hall, Accra",
      description: "An evening in Accra.",
      startsAt: "2026-01-01T19:00:00.000Z",
      endsAt: "2026-01-01T23:00:00.000Z",
      hostName: HOST,
      posterUrl: "/home/posters/p11.jpg",
      isExample: true,
      status: "published",
      visibility: "public",
      organizerId: "org-example",
      tiers: [{ id: "t-ended", name: "General", pricePesewas: 10000, admitsCount: 1, quantity: 10, remaining: 10 }],
    },
    {
      id: "e-private",
      slug: "example-private",
      title: "Private listening",
      venue: "Room, Accra",
      description: "Only people with the private link should see the tickets.",
      startsAt: "2027-05-01T19:00:00.000Z",
      endsAt: "2027-05-01T22:00:00.000Z",
      hostName: HOST,
      posterUrl: "/home/posters/p08.jpg",
      isExample: true,
      status: "published",
      visibility: "private",
      privateKey: "example-private-key",
      organizerId: "org-example",
      tiers: [{ id: "t-private", name: "General", pricePesewas: 10000, admitsCount: 1, quantity: 20, remaining: 20 }],
    },
    {
      id: "e-paused",
      slug: "example-paused",
      title: "Street Art Walk",
      venue: "Pavilion, Accra",
      description: "Sales are paused. Buyers are not shown the numbers.",
      startsAt: "2027-06-12T16:00:00.000Z",
      endsAt: "2027-06-12T22:00:00.000Z",
      hostName: HOST,
      posterUrl: "/home/posters/p06.jpg",
      isExample: true,
      status: "published",
      visibility: "public",
      organizerId: "org-example",
      salesPaused: true,
      tiers: [{ id: "t-paused", name: "General", pricePesewas: 10000, admitsCount: 1, quantity: 40, remaining: 40 }],
    },
  ];
}

function toPublic(event: MemoryEvent, tiers: PublicTier[], capBlocked: boolean): PublicEvent {
  const times = shownTimes(event);
  const ended = new Date(times.endsAt).getTime() < Date.now();
  return {
    id: event.id,
    slug: event.slug,
    title: event.title,
    venue: event.venue,
    description: event.description,
    startsAt: times.startsAt,
    endsAt: times.endsAt,
    hostName: event.hostName,
    posterUrl: event.posterUrl,
    isExample: event.isExample,
    status: ended ? "ended" : event.status,
    privateLocked: false,
    capBlocked,
    whatsappSales: event.whatsappSales !== false,
    tiers,
  };
}

class MemoryStore {
  organiser = { id: "org-example", name: HOST, whatsapp: "", payoutReady: false, cap: 300000 };
  events: MemoryEvent[] = seedEvents();
  holds: Hold[] = [];
  orders: Order[] = [];
  payments: Payment[] = [];
  coupons: Coupon[] = [];
  packs: { eventId: string; bought: number; used: number }[] = [];
  packPayments: {
    reference: string;
    eventId: string;
    size: number;
    buyerTotalPesewas: number;
    status: "pending" | "verified";
    key: string;
    authorizationUrl?: string;
    result?: string;
  }[] = [];
  recipient: {
    status: "pending" | "verified" | "needs_fix";
    name?: string;
    network?: string;
    accountNumber?: string;
    code?: string;
  } | null = null;
  private tails = new Map<string, Promise<unknown>>();
  inbox = new Set<string>();
  refundRetries: {
    reference: string;
    amountPesewas: number;
    reason: string;
    status: "failed" | "sent" | "recorded" | "needs_attention" | "succeeded";
    tries: number;
    nextTryAt: number;
    probed?: boolean;
    refundReference?: string;
    lastError?: string;
  }[] = [];

  private lock<T>(key: string, fn: () => T): Promise<T> {
    const prev = this.tails.get(key) ?? Promise.resolve();
    const run = prev.then(() => fn(), () => fn());
    this.tails.set(
      key,
      run.then(
        () => undefined,
        () => undefined,
      ),
    );
    return run;
  }

  private expire() {
    const now = Date.now();
    for (const hold of this.holds) {
      if (hold.status === "active" && hold.expiresAt <= now) {
        hold.status = "expired";
        const order = this.orders.find((item) => item.id === hold.orderId);
        if (order && order.status === "held") order.status = "expired";
      }
    }
  }

  private remaining(tier: Tier): number {
    this.expire();
    const held = this.holds
      .filter((hold) => hold.tierId === tier.id && hold.status === "active")
      .reduce((sum, hold) => sum + hold.quantity, 0);
    const paid = this.orders
      .filter((order) => order.tierId === tier.id && order.status === "paid")
      .reduce((sum, order) => sum + order.quantity, 0);
    return Math.max(0, tier.quantity - held - paid);
  }

  private committedFace(): number {
    this.expire();
    return this.orders
      .filter((order) => order.status === "paid" || order.status === "held" || order.status === "pending_payment")
      .filter((order) => {
        if (order.status === "paid") return true;
        const hold = this.holds.find((item) => item.id === order.holdId);
        return hold?.status === "active";
      })
      .reduce((sum, order) => sum + order.facePesewas, 0);
  }

  getEvent(slug: string, key?: string): PublicEvent | null {
    const event = this.events.find((item) => item.slug === slug);
    if (!event || (event.status !== "published" && event.status !== "ended")) return null;
    if (event.visibility === "private" && event.privateKey !== key) {
      return {
        id: event.id,
        slug: event.slug,
        title: event.title,
        venue: "",
        description: "",
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        hostName: "",
        posterUrl: "",
        isExample: event.isExample,
        status: "published",
        privateLocked: true,
        capBlocked: false,
        whatsappSales: false,
        tiers: [],
      };
    }
    const tiers = event.tiers.map((tier) => ({ ...tier, remaining: this.remaining(tier) }));
    const freeOnly = tiers.every((tier) => tier.pricePesewas === 0);
    const capBlocked = Boolean(event.salesPaused) || (!freeOnly && this.committedFace() >= this.organiser.cap);
    return toPublic(event, tiers, capBlocked);
  }

  listMine() {
    return this.events.filter((event) => event.organizerId === this.organiser.id);
  }

  saveProfile(name: string, whatsapp: string) {
    this.organiser.name = name.trim();
    this.organiser.whatsapp = whatsapp.trim();
    return this.organiser;
  }

  createEvent(input: {
    title: string;
    venue: string;
    startsAt: string;
    endsAt: string;
    description: string;
    visibility: "public" | "private";
    tiers: { name: string; pricePesewas: number; quantity: number; admitsCount: number }[];
  }) {
    const slug = `example-${input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40)}-${crypto.randomUUID().slice(0, 8)}`;
    const event: MemoryEvent = {
      id: crypto.randomUUID(),
      slug,
      title: input.title.trim(),
      venue: input.venue.trim(),
      description: input.description.trim(),
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      hostName: this.organiser.name,
      posterUrl: POSTER,
      isExample: true,
      status: "draft",
      visibility: input.visibility,
      privateKey: input.visibility === "private" ? crypto.randomUUID() : undefined,
      organizerId: this.organiser.id,
      tiers: input.tiers.map((tier, index) => ({
        id: crypto.randomUUID(),
        name: tier.name,
        pricePesewas: tier.pricePesewas,
        admitsCount: tier.admitsCount,
        quantity: tier.quantity,
        remaining: tier.quantity,
        sort: index,
      })) as Tier[],
    };
    this.events.push(event);
    return event;
  }

  publish(id: string) {
    const event = this.events.find((item) => item.id === id);
    if (!event) return { ok: false as const, error: "not_found" };
    const hasValidTier = event.tiers.some((tier) => tier.name.trim().length > 0 && tier.quantity > 0);
    if (!hasValidTier) return { ok: false as const, error: "needs_tier" };
    const paid = event.tiers.some((tier) => tier.pricePesewas > 0);
    if (paid && !this.organiser.payoutReady) return { ok: false as const, error: "needs_payout" };
    event.status = "published";
    return { ok: true as const, slug: event.slug };
  }

  setVisibility(id: string, visibility: "public" | "private") {
    const event = this.events.find((item) => item.id === id);
    if (!event) return;
    event.visibility = visibility;
    if (visibility === "private" && !event.privateKey) event.privateKey = crypto.randomUUID();
  }

  saveRecipient(input: {
    accountName: string;
    network: string;
    accountNumber?: string;
    code?: string;
    status: "pending" | "verified" | "needs_fix";
  }) {
    const loose = input.accountName.trim().toLowerCase() === this.organiser.name.trim().toLowerCase();
    const status = loose ? input.status : "needs_fix";
    this.recipient = {
      status,
      name: input.accountName,
      network: input.network,
      accountNumber: input.accountNumber,
      code: status === "verified" ? input.code : undefined,
    };
    this.organiser.payoutReady = status === "verified";
    return this.recipient;
  }

  upsertCoupon(input: Coupon) {
    const existing = this.coupons.find((coupon) => coupon.eventId === input.eventId && coupon.code === input.code);
    if (existing) Object.assign(existing, input, { uses: existing.uses });
    else this.coupons.push({ ...input, uses: 0, active: true });
  }

  invalidateCoupon(eventId: string, code: string) {
    const coupon = this.coupons.find((item) => item.eventId === eventId && item.code === code.toUpperCase());
    if (coupon) coupon.active = false;
  }

  listCoupons(eventId: string) {
    return this.coupons.filter((coupon) => coupon.eventId === eventId);
  }

  createHold(eventId: string, tierId: string, quantity: number, key: string) {
    return this.lock(tierId, () => {
      this.expire();
      if (key.trim().length < 16) return { ok: false, error: "bad_key", message: checkoutMessage("not_found") };
      const existing = this.holds.find((hold) => hold.key === key);
      if (existing) {
        const order = this.orders.find((item) => item.id === existing.orderId)!;
        return { ok: true, replay: true, holdId: existing.id, orderId: order.id, expiresAt: new Date(existing.expiresAt).toISOString(), buyerTotalPesewas: order.buyerTotalPesewas };
      }
      const event = this.events.find((item) => item.id === eventId);
      const tier = event?.tiers.find((item) => item.id === tierId);
      if (!event || !tier || saleClosed(event)) return { ok: false, error: "not_on_sale", message: checkoutMessage("not_on_sale") };
      if (quantity < 1 || quantity > 10 || quantity * tier.admitsCount > 10) {
        return { ok: false, error: "too_many_people", message: checkoutMessage("too_many_people") };
      }
      if (this.remaining(tier) < quantity) return { ok: false, error: "sold_out", message: checkoutMessage("sold_out") };
      const quote = quoteOrder([{ unitPricePesewas: tier.pricePesewas, quantity, admitsCount: tier.admitsCount }]);
      if (quote.ticketPesewas > 0 && (event.salesPaused || this.committedFace() + quote.ticketPesewas > this.organiser.cap)) {
        return { ok: false, error: "sales_cap", message: checkoutMessage("sales_cap") };
      }
      const orderId = crypto.randomUUID();
      const holdId = crypto.randomUUID();
      const expiresAt = Date.now() + 10 * 60 * 1000;
      this.orders.push({
        id: orderId,
        eventId,
        organizerId: event.organizerId,
        holdId,
        status: "held",
        ticketPesewas: quote.ticketPesewas,
        bookingFeePesewas: quote.bookingFeePesewas,
        paymentFeePesewas: quote.paymentFeePesewas,
        buyerTotalPesewas: quote.buyerTotalPesewas,
        facePesewas: quote.ticketPesewas,
        createdAt: Date.now(),
        tierId,
        quantity,
        admitsCount: tier.admitsCount,
        unitPrice: tier.pricePesewas,
      });
      this.holds.push({ id: holdId, orderId, eventId, tierId, quantity, expiresAt, status: "active", extended: 0, key });
      return { ok: true, replay: false, holdId, orderId, expiresAt: new Date(expiresAt).toISOString(), buyerTotalPesewas: quote.buyerTotalPesewas, quote };
    });
  }

  applyCoupon(orderId: string, code: string) {
    const order = this.orders.find((item) => item.id === orderId);
    if (!order || (order.status !== "held" && order.status !== "pending_payment")) {
      return { ok: false, error: "not_active", message: checkoutMessage("not_active") };
    }
    const coupon = this.coupons.find((item) => item.eventId === order.eventId && item.code === code.toUpperCase());
    if (!coupon || !coupon.active) return { ok: false, error: "wrong", message: checkoutMessage("wrong") };
    if (coupon.expiresAt && coupon.expiresAt <= Date.now()) return { ok: false, error: "expired", message: checkoutMessage("expired") };
    const reserved = this.orders.filter((item) => {
      if (item.id === order.id || item.eventId !== order.eventId || item.coupon !== coupon.code) return false;
      if (item.status === "paid") return true;
      if (item.status !== "held" && item.status !== "pending_payment") return false;
      const held = this.holds.find((hold) => hold.id === item.holdId);
      return Boolean(held && held.status === "active" && held.expiresAt > Date.now());
    }).length;
    if (coupon.maxUses != null && (coupon.uses >= coupon.maxUses || reserved >= coupon.maxUses)) {
      return { ok: false, error: "used_up", message: checkoutMessage("used_up") };
    }
    const quote = quoteOrder([
      {
        unitPricePesewas: order.unitPrice,
        quantity: order.quantity,
        admitsCount: order.admitsCount,
        discountBps: coupon.kind === "percent" ? (coupon.percentOff ?? 0) * 100 : 0,
        discountPesewas: coupon.kind === "fixed" ? coupon.amountOffPesewas ?? 0 : 0,
      },
    ]);
    if (quote.ticketPesewas === 0) {
      const people = order.quantity * order.admitsCount;
      const alreadyUsed = this.orders
        .filter((item) => {
          if (item.id === order.id || item.eventId !== order.eventId || item.facePesewas !== 0) return false;
          if (item.status === "paid") return true;
          if (item.status !== "held" && item.status !== "pending_payment") return false;
          const held = this.holds.find((hold) => hold.id === item.holdId);
          return Boolean(held && held.status === "active" && held.expiresAt > Date.now());
        })
        .reduce((sum, item) => sum + item.quantity * item.admitsCount, 0);
      const packLeft = this.packs
        .filter((pack) => pack.eventId === order.eventId)
        .reduce((sum, pack) => sum + pack.bought - pack.used, 0);
      if (!freeTicketRedemptionFits({ people, alreadyUsed, packLeft })) {
        return { ok: false, error: "allowance", message: checkoutMessage("allowance") };
      }
    }
    order.ticketPesewas = quote.ticketPesewas;
    order.bookingFeePesewas = quote.bookingFeePesewas;
    order.paymentFeePesewas = quote.paymentFeePesewas;
    order.buyerTotalPesewas = quote.buyerTotalPesewas;
    order.facePesewas = quote.ticketPesewas;
    order.coupon = coupon.code;
    return { ok: true, quote, code: coupon.code };
  }

  extendHold(holdId: string) {
    this.expire();
    const hold = this.holds.find((item) => item.id === holdId);
    if (!hold || hold.status !== "active") return { ok: false, error: "not_active" };
    if (hold.extended > 0) return { ok: false, error: "already_extended", expiresAt: new Date(hold.expiresAt).toISOString() };
    if (hold.expiresAt > Date.now() + 2 * 60 * 1000) return { ok: false, error: "not_yet", expiresAt: new Date(hold.expiresAt).toISOString() };
    hold.expiresAt = Date.now() + 5 * 60 * 1000;
    hold.extended = 1;
    return { ok: true, expiresAt: new Date(hold.expiresAt).toISOString() };
  }

  createPayment(input: {
    orderId: string;
    idempotencyKey: string;
    channel: string;
    network: string | null;
    name: string;
    phone: string;
    email: string;
  }) {
    const order = this.orders.find((item) => item.id === input.orderId);
    if (!order) return { ok: false as const, error: "not_found" };
    if (order.buyerTotalPesewas === 0) return { ok: false as const, error: "use_free_claim" };
    const pending = this.payments.find((payment) => payment.orderId === order.id && payment.status === "pending");
    if (pending) return { ok: true as const, replay: true, reference: pending.reference, amountPesewas: pending.amountPesewas };
    const hold = this.holds.find((item) => item.id === order.holdId);
    this.expire();
    if (!hold || hold.status !== "active") return { ok: false as const, error: "hold_expired" };
    const reference = `mt_${crypto.randomUUID().replace(/-/g, "")}`;
    this.payments.push({
      reference,
      orderId: order.id,
      amountPesewas: order.buyerTotalPesewas,
      currency: "GHS",
      status: "pending",
      channel: input.channel,
      idempotencyKey: input.idempotencyKey,
    });
    order.status = "pending_payment";
    order.name = input.name.trim();
    order.phone = input.phone;
    order.email = input.email;
    return { ok: true as const, replay: false, reference, amountPesewas: order.buyerTotalPesewas };
  }

  rememberCheckoutLink(reference: string, url: string) {
    const payment = this.payments.find((item) => item.reference === reference && item.status === "pending");
    if (!payment || !url.startsWith("https://checkout.paystack.com/")) return "";
    if (!payment.authorizationUrl) payment.authorizationUrl = url;
    return payment.authorizationUrl;
  }

  markPaid(reference: string, amount: number, currency: string) {
    const payment = this.payments.find((item) => item.reference === reference);
    if (!payment) return { ok: false, result: "not_found" };
    const order = this.orders.find((item) => item.id === payment.orderId)!;
    if (currency !== "GHS" || amount !== payment.amountPesewas || amount !== order.buyerTotalPesewas) {
      const first = payment.result !== "amount_mismatch";
      payment.result = "amount_mismatch";
      return first
        ? { ok: false, result: "amount_mismatch", refund_pesewas: amount, includes_fees: true }
        : { ok: false, result: "amount_mismatch" };
    }
    if (payment.status === "verified") return { ok: true, result: "duplicate_noop" };
    if (order.status === "paid") {
      payment.status = "refund_due";
      payment.result = "duplicate_refund";
      return { ok: true, result: "duplicate_refund", refund_pesewas: order.buyerTotalPesewas, includes_fees: true };
    }
    if (order.coupon) {
      const coupon = this.coupons.find((item) => item.code === order.coupon && item.eventId === order.eventId);
      const paidOthers = this.orders.filter(
        (item) => item.id !== order.id && item.eventId === order.eventId && item.coupon === order.coupon && item.status === "paid",
      ).length;
      if (coupon?.maxUses != null && paidOthers >= coupon.maxUses) {
        order.status = "refunded";
        order.outcome = "coupon_exhausted";
        payment.status = "refund_due";
        payment.result = "coupon_exhausted";
        return { ok: true, result: "coupon_exhausted", refund_pesewas: order.buyerTotalPesewas, includes_fees: true };
      }
    }
    const tier = this.events.flatMap((event) => event.tiers).find((item) => item.id === order.tierId)!;
    const hold = this.holds.find((item) => item.id === order.holdId);
    const heldByOthers = this.holds
      .filter((item) => item.tierId === tier.id && item.status === "active" && item.id !== hold?.id)
      .reduce((sum, item) => sum + item.quantity, 0);
    const paid = this.orders
      .filter((item) => item.tierId === tier.id && item.status === "paid")
      .reduce((sum, item) => sum + item.quantity, 0);
    if (heldByOthers + paid + order.quantity <= tier.quantity) {
      const late = !(hold && hold.status === "active" && hold.expiresAt > Date.now());
      order.status = "paid";
      order.outcome = late ? "late_paid" : "paid";
      payment.status = "verified";
      if (hold && hold.status === "active") hold.status = "converted";
      payment.result = order.outcome;
      if (order.coupon) {
        const coupon = this.coupons.find((item) => item.code === order.coupon && item.eventId === order.eventId);
        if (coupon) coupon.uses += 1;
      }
      return { ok: true, result: order.outcome };
    }
    order.status = "refunded";
    order.outcome = "late_refund";
    payment.status = "refund_due";
    payment.result = "late_refund";
    return { ok: true, result: "late_refund", refund_pesewas: order.ticketPesewas, includes_fees: false };
  }

  status(reference: string) {
    if (reference.startsWith("free_")) {
      const order = this.orders.find((item) => item.id === reference.slice(5));
      const event = this.events.find((item) => item.id === order?.eventId);
      return { payment: null, order, event };
    }
    const payment = this.payments.find((item) => item.reference === reference);
    if (!payment) return null;
    const order = this.orders.find((item) => item.id === payment.orderId);
    const event = this.events.find((item) => item.id === order?.eventId);
    return { payment, order, event };
  }

  freeClaim(input: { eventId: string; tierId: string; quantity: number; name: string; phone: string; key: string }) {
    return this.lock(input.tierId, () => {
      const existing = this.orders.find((order) => order.key === input.key && order.status === "paid");
      if (existing) {
        if (existing.phone !== input.phone) {
          return { ok: false, error: "idempotency_conflict", message: checkoutMessage("idempotency_conflict") };
        }
        return { ok: true, replay: true, orderId: existing.id };
      }
      const event = this.events.find((item) => item.id === input.eventId);
      const tier = event?.tiers.find((item) => item.id === input.tierId);
      if (!event || !tier || tier.pricePesewas !== 0) return { ok: false, error: "not_free", message: checkoutMessage("not_free") };
      if (saleClosed(event)) return { ok: false, error: "not_on_sale", message: checkoutMessage("not_on_sale") };
      const people = input.quantity * tier.admitsCount;
      const usedByPhone = this.orders
        .filter((order) => order.eventId === input.eventId && order.phone === input.phone && order.status === "paid")
        .reduce((sum, order) => sum + order.quantity * order.admitsCount, 0);
      if (usedByPhone + people > 10) return { ok: false, error: "phone_limit", message: checkoutMessage("phone_limit") };
      if (this.remaining(tier) < input.quantity) return { ok: false, error: "sold_out", message: checkoutMessage("sold_out") };
      const freeUsed = this.orders
        .filter((order) => order.eventId === input.eventId && order.status === "paid" && order.facePesewas === 0)
        .reduce((sum, order) => sum + order.quantity * order.admitsCount, 0);
      if (freeUsed + people > 100) {
        const left = this.packs.filter((pack) => pack.eventId === input.eventId).reduce((sum, pack) => sum + pack.bought - pack.used, 0);
        if (left < freeUsed + people - 100) return { ok: false, error: "allowance", message: checkoutMessage("allowance") };
      }
      const orderId = crypto.randomUUID();
      this.orders.push({
        id: orderId,
        eventId: input.eventId,
        organizerId: event.organizerId,
        holdId: "",
        status: "paid",
        name: input.name.trim(),
        phone: input.phone,
        ticketPesewas: 0,
        bookingFeePesewas: 0,
        paymentFeePesewas: 0,
        buyerTotalPesewas: 0,
        facePesewas: 0,
        createdAt: Date.now(),
        tierId: tier.id,
        quantity: input.quantity,
        admitsCount: tier.admitsCount,
        unitPrice: 0,
        outcome: "free",
        key: input.key,
      });
      return { ok: true, replay: false, orderId, name: input.name.trim() };
    });
  }

  sales(eventId: string): SalesSummary {
    const paid = this.orders.filter((order) => order.eventId === eventId && order.status === "paid");
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return {
      ticketsSold: paid.reduce((sum, order) => sum + order.quantity * order.admitsCount, 0),
      facePesewas: paid.reduce((sum, order) => sum + order.facePesewas, 0),
      buyerTotalPesewas: paid.reduce((sum, order) => sum + order.buyerTotalPesewas, 0),
      todayFacePesewas: paid.filter((order) => order.createdAt >= start.getTime()).reduce((sum, order) => sum + order.facePesewas, 0),
    };
  }

  findEvent(id: string) {
    return this.events.find((event) => event.id === id) ?? null;
  }

  startPack(eventId: string, size: number, key: string, quote: FeeQuote) {
    if (key.trim().length < 16) return { ok: false as const, error: "bad_key" };
    if (!this.events.some((event) => event.id === eventId)) return { ok: false as const, error: "needs_fix" };
    const existing = this.packPayments.find((payment) => payment.key === key);
    if (existing) {
      return {
        ok: true as const,
        replay: true,
        reference: existing.reference,
        amountPesewas: existing.buyerTotalPesewas,
        authorizationUrl: existing.authorizationUrl,
      };
    }
    const reference = `pk_${crypto.randomUUID().replace(/-/g, "")}`;
    this.packPayments.push({
      reference,
      eventId,
      size,
      buyerTotalPesewas: quote.buyerTotalPesewas,
      status: "pending",
      key,
    });
    return { ok: true as const, replay: false, reference, amountPesewas: quote.buyerTotalPesewas };
  }

  savePackAuthorization(reference: string, url: string) {
    const payment = this.packPayments.find((item) => item.reference === reference && item.status === "pending");
    if (payment && !payment.authorizationUrl) payment.authorizationUrl = url;
  }

  markPackPaid(reference: string, amount: number, currency: string) {
    const payment = this.packPayments.find((item) => item.reference === reference);
    if (!payment) return null;
    if (currency !== "GHS" || amount !== payment.buyerTotalPesewas) {
      const first = payment.result !== "amount_mismatch";
      payment.result = "amount_mismatch";
      return first
        ? { ok: false, result: "amount_mismatch", refund_pesewas: amount, includes_fees: true }
        : { ok: false, result: "amount_mismatch" };
    }
    if (payment.status === "verified") return { ok: true, result: "duplicate_noop" };
    payment.status = "verified";
    payment.result = "pack_recorded";
    this.packs.push({ eventId: payment.eventId, bought: payment.size, used: 0 });
    return { ok: true, result: "pack_recorded" };
  }
}

function saleClosed(event: MemoryEvent): boolean {
  if (event.status !== "published") return true;
  return Boolean(event.endsAt) && new Date(event.endsAt).getTime() <= Date.now();
}

const globalStore = globalThis as typeof globalThis & { __myticketMemory?: MemoryStore };

export function memoryStore(): MemoryStore {
  if (!globalStore.__myticketMemory) globalStore.__myticketMemory = new MemoryStore();
  return globalStore.__myticketMemory;
}

export function isLocalPreview(): boolean {
  return appEnvironment() === "local" && !process.env.SUPABASE_SERVICE_ROLE_KEY;
}

export type { Coupon };
