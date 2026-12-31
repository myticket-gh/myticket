import Link from "next/link";
import { notFound } from "next/navigation";

import { EmptySales } from "@/components/organizer/frames/EmptySales";
import { LiveManage } from "@/components/organizer/hub/LiveManage";
import { CancelledManageScreen, type HubLink, type HubTier } from "@/components/organizer/hub/Screens";
import { verifyAndMark } from "@/lib/checkout/server";
import { isConfigMissing } from "@/lib/env/myticket";
import { formatCedis } from "@/lib/fees/quote";
import { FREE_PACKS, loadCoupons, loadOrganiser, loadSales, noticeText } from "@/lib/organizer/actions";
import { PublishSuccess } from "@/components/organizer/hub/PublishSuccess";
import { headers } from "next/headers";
import { loadFreeUsage } from "@/lib/organizer/manage-data";
import { guestCounts } from "@/lib/organizer/frame-model";
import { loadGuestBoard } from "@/lib/organizer/live-frames";
import { eventCapacity } from "@/lib/organizer/live-frames";

const ERROR_NOTICES = new Set([
  "poster-type",
  "poster-store",
  "draft_tier_failed",
  "draft_save_failed",
  "draft_dates",
  "draft_details",
  "needs_fix",
  "needs_payout",
  "needs_tier",
]);

/**
 * Absolute site origin for share links. Prefers the configured site URL and never
 * trusts x-forwarded-host, which a client can spoof. Falls back to the Host header
 * only when it is a plain host name.
 */
function publicSiteOrigin(h: { get(name: string): string | null }): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === "https:" || url.protocol === "http:") return url.origin;
    } catch {
      // Fall through to the request host.
    }
  }
  const host = (h.get("host") ?? "").trim().toLowerCase();
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/.test(host)) return "https://myticket.gh";
  const local = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  return `${local ? "http" : "https"}://${host}`;
}

function whenLabel(startsAt: string, endsAt: string, visibility: string, draft = false): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  const day = start.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const startTime = start.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" });
  const endTime = end.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" });
  const vis = draft ? "Draft" : visibility === "private" ? "Private" : "Public";
  return `${day}, ${startTime} – ${endTime} · ${vis}`;
}

export default async function EventEditor({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; published?: string; reference?: string; trxref?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  let notice = query.notice;
  const returned = query.reference || query.trxref;
  if (returned?.startsWith("pk_")) {
    try {
      const settled = await verifyAndMark(returned);
      const result = settled && "marked" in settled ? settled.marked.result : "";
      if (result === "pack_recorded" || result === "duplicate_noop") notice = "pack-paid";
      else if (result === "amount_mismatch") notice = "pack-mismatch";
      else notice = notice ?? "pack-pending";
    } catch (error) {
      if (!isConfigMissing(error)) throw error;
      notice = "config_missing";
    }
  }
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) notFound();
  const coupons = await loadCoupons(id);
  const publicHref = event.visibility === "private" && event.privateKey ? `/e/${event.slug}?k=${event.privateKey}` : `/e/${event.slug}`;
  let sales: { ticketsSold: number; facePesewas: number } | null = null;
  try {
    sales = await loadSales(id);
  } catch {
    sales = null;
  }
  const noSales = sales != null && sales.ticketsSold === 0 && sales.facePesewas === 0;
  const organiserName = "name" in data && data.name ? data.name : "Organiser";
  const freeUsage = await loadFreeUsage(id);
  const guests = await loadGuestBoard(id, "");
  const counts = guestCounts(guests.guests);
  const base = `/organizer/events/${event.id}`;
  const capacity = eventCapacity(event.tiers);
  const links: HubLink[] = [
    { href: `${base}/tickets`, icon: "ticket", title: "Tickets and sales periods", detail: `${event.tiers.length} types` },
    { href: `${base}/share`, icon: "link", title: "Share kit", detail: "Short link and QR poster to print" },
    { href: `${base}/promoters`, icon: "trend", title: "Promoter links", detail: "Sales per link" },
    { href: `${base}/lineup`, icon: "music", title: "Lineup and Good to know", detail: "Artists, age, doors, dress code" },
    { href: `${base}/coupons/new`, icon: "tag", title: "Coupons", detail: `${coupons.filter((coupon) => coupon.active).length} active` },
    { href: `${base}/guests`, icon: "users", title: "Guests", detail: `${counts.going} going · search and check in` },
    { href: `${base}/gate`, icon: "users", title: "Hosts and gate staff", detail: "Roles and scanners" },
    { href: `${base}/featured`, icon: "spark", title: "Featured", detail: "Homepage slots" },
    { href: `${base}/whatsapp`, icon: "chat", title: "WhatsApp sales", detail: "On or off for this event" },
    { href: `${base}/visibility`, icon: "globe", title: "Visibility and capacity", detail: `${event.visibility === "private" ? "Private" : "Public"} · ${capacity} max` },
    { href: `${base}/getting-in`, icon: "door", title: "Getting in", detail: "Location instructions" },
    { href: `${base}/ticket-qr`, icon: "shield", title: "Ticket QR and Wallet", detail: "Rotating QR · Wallet backup" },
  ];
  const tiers: HubTier[] = event.tiers.map((tier) => ({
    name: tier.name,
    pricePesewas: tier.pricePesewas,
    admitsCount: tier.admitsCount,
    soldLabel: `${tier.quantity} tickets`,
    period: event.status === "draft" ? "Draft" : "On sale",
  }));

  const extras = (
    <div className="hb-live-extra">
      {notice && notice !== "published" ? (
        <p className={ERROR_NOTICES.has(notice) ? "note note-danger" : "note"} role={ERROR_NOTICES.has(notice) ? "alert" : "status"}>
          {noticeText(notice) ?? notice}
        </p>
      ) : null}
      {noSales ? (
        <EmptySales
          title={event.title}
          when={whenLabel(event.startsAt, event.endsAt, event.visibility, event.status === "draft")}
          sold={0}
          capacity={capacity}
          path={publicHref}
          backHref="/organizer/events"
          organiserName={organiserName}
          posterHref={`/organizer/events/${event.id}/poster`}
          framed={false}
        />
      ) : null}
      {freeUsage?.runningOut ? (
        <section className="note note-warn" aria-labelledby="free-running">
          <h2 id="free-running">
            {freeUsage.used} of {freeUsage.allowance} free tickets used
          </h2>
          <p>When they run out, sign-ups stop. Add a pack to keep them open.</p>
          <p>
            <Link href={`${base}/packs`}>Add a pack</Link>
          </p>
        </section>
      ) : null}
      {event.status !== "published" && event.status !== "cancelled" ? (
        (() => {
          const hasValidTier = event.tiers.some((tier) => tier.name.trim().length > 0 && tier.quantity > 0);
          return (
            <div>
              {!hasValidTier ? (
                <p className="note note-danger" role="alert">
                  Add at least one ticket type before publishing.{" "}
                  <Link href={`${base}/tickets`}>Add a ticket type</Link>
                </p>
              ) : null}
              <form action="/api/organizer" method="post">
                <input type="hidden" name="action" value="publish" />
                <input type="hidden" name="eventId" value={event.id} />
                <button className="btn btn-primary" type="submit" disabled={!hasValidTier}>
                  Publish
                </button>
              </form>
            </div>
          );
        })()
      ) : null}
      <form className="form-stack" action="/api/organizer" method="post" encType="multipart/form-data">
        <input type="hidden" name="action" value="poster" />
        <input type="hidden" name="eventId" value={event.id} />
        <label>
          Poster
          <input name="poster" type="file" accept="image/jpeg,image/png,image/webp" />
        </label>
        <p className="meta">JPEG, PNG or WebP.</p>
        <button className="btn btn-quiet" type="submit">
          Upload poster
        </button>
      </form>
      <div className="organiser-layout">
        <div>
          <h2>Coupons</h2>
          <ul>
            {coupons.map((coupon) => (
              <li key={coupon.code}>
                {coupon.code} · {coupon.kind} · {coupon.active ? "active" : "off"} · used {coupon.uses}
                {coupon.active ? (
                  <form action="/api/organizer" method="post">
                    <input type="hidden" name="action" value="invalidate" />
                    <input type="hidden" name="eventId" value={event.id} />
                    <input type="hidden" name="code" value={coupon.code ?? ""} />
                    <button className="btn btn-quiet" type="submit">
                      Turn off {coupon.code}
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
          <form className="form-stack" action="/api/organizer" method="post">
            <input type="hidden" name="action" value="coupon" />
            <input type="hidden" name="eventId" value={event.id} />
            <label>
              Code
              <input name="code" required maxLength={24} autoCapitalize="characters" />
            </label>
            <label>
              Kind
              <select name="kind" defaultValue="percent">
                <option value="percent">Percent off</option>
                <option value="fixed">Cedis off each ticket</option>
              </select>
            </label>
            <label>
              Amount
              <input name="value" inputMode="decimal" required defaultValue="10" />
            </label>
            <label>
              Use limit
              <input name="maxUses" inputMode="numeric" placeholder="Leave blank for no limit" />
            </label>
            <label>
              Expires
              <input name="expires" type="datetime-local" />
            </label>
            <button className="btn btn-quiet" type="submit">
              Save coupon
            </button>
          </form>
        </div>
        <aside className="side-panel">
          <h2>Free ticket packs</h2>
          <p>First 100 free tickets included.</p>
          <ul>
            {FREE_PACKS.map((pack) => (
              <li key={pack.size}>
                {pack.size} tickets · pack {formatCedis(pack.facePesewas)}, booking {formatCedis(pack.bookingFeePesewas)}, payment {formatCedis(pack.paymentFeePesewas)}, total {formatCedis(pack.pricePesewas)}
                <form action="/api/organizer" method="post">
                  <input type="hidden" name="action" value="pack" />
                  <input type="hidden" name="eventId" value={event.id} />
                  <input type="hidden" name="size" value={pack.size} />
                  <input type="hidden" name="idempotencyKey" value={crypto.randomUUID()} />
                  <button className="btn btn-quiet" type="submit">
                    Buy {pack.size} tickets
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </aside>
      </div>
      <p>
        <Link href={`${base}/sales`}>Sales</Link>
        {" · "}
        <Link href="/organizer/payouts">Payouts</Link>
      </p>
    </div>
  );

  if (event.status === "cancelled") {
    return (
      <>
        <CancelledManageScreen
          organiserName={organiserName}
          backHref="/organizer/events"
          title={event.title}
          when={`${new Date(event.startsAt).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} · cancelled`}
          refundsHref={`${base}/refunds`}
          duplicateHref="/organizer/events/new"
          sent={0}
          total={sales?.ticketsSold ?? 0}
          waiting={0}
          heldPesewas={sales?.facePesewas ?? 0}
        />
        {extras}
      </>
    );
  }

  const publicUrl = publicSiteOrigin(await headers()) + publicHref;
  const whatsappHref = "https://wa.me/?text=" + encodeURIComponent(event.title + " " + publicUrl);
  // Only the redirect right after publishing carries published=1. Later visits stay quiet.
  const showLiveCard = query.published === "1" && event.status === "published";

  return (
    <>
    {showLiveCard ? (
      <PublishSuccess publicHref={publicHref} publicUrl={publicUrl} whatsappHref={whatsappHref} />
    ) : null}
    <LiveManage
      eventBase={base}
      extras={extras}
      model={{
        organiserName,
        posterUrl: event.posterUrl ?? null,
        viewHref: publicHref,
        backHref: "/organizer/events",
        title: event.title,
        when: whenLabel(event.startsAt, event.endsAt, event.visibility, event.status === "draft"),
        sold: sales?.ticketsSold ?? 0,
        capacity,
        salesPesewas: sales?.facePesewas ?? 0,
        checkedIn: counts.checkedIn,
        dashboardHref: `${base}/dashboard`,
        shareHref: `${base}/share`,
        editHref: event.status === "draft" ? `/organizer/events/${event.id}/edit` : undefined,
        changeDateHref: event.status === "published" ? `${base}/date` : undefined,
        statusLabel: event.status === "draft" ? "Draft" : event.status === "ended" ? "Ended" : undefined,
        scanHref: `${base}/gate`,
        ticketsHref: `${base}/tickets`,
        addTicketHref: `${base}/tickets`,
        links,
        tiers,
      }}
    />
  </>
  );
}
