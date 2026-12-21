import Link from "next/link";
import { notFound } from "next/navigation";

import { OrganiserChrome } from "@/components/organizer/Chrome";
import { EmptySales } from "@/components/organizer/frames/EmptySales";
import { verifyAndMark } from "@/lib/checkout/server";
import { isConfigMissing } from "@/lib/env/myticket";
import { formatCedis } from "@/lib/fees/quote";
import { FREE_PACKS, loadCoupons, loadOrganiser, loadSales } from "@/lib/organizer/actions";
import { loadFreeUsage } from "@/lib/organizer/manage-data";
import { eventCapacity, eventWhenLabel } from "@/lib/organizer/live-frames";

export default async function EventEditor({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; reference?: string; trxref?: string }>;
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

  return (
    <OrganiserChrome title={event.title} notice={notice} wide>
      {noSales ? (
        <EmptySales
          title={event.title}
          when={eventWhenLabel(event.startsAt)}
          sold={0}
          capacity={eventCapacity(event.tiers)}
          path={publicHref}
          backHref="/organizer/events"
          organiserName={organiserName}
          posterHref={`/organizer/events/${event.id}/poster`}
          framed={false}
        />
      ) : null}
      <p>
        {event.status} · {event.visibility}
      </p>
      {event.status === "cancelled" ? (
        <section className="note" aria-labelledby="cancelled-manage">
          <h2 id="cancelled-manage">Cancelled</h2>
          <p>Refunds in progress, sent, and needs attention are listed on refund progress. Money stays in the hold until each refund is sent. Within 14 working days. Fees are non-refundable.</p>
          <p>
            <Link href={`/organizer/events/${event.id}/refunds`}>Refund progress</Link>
          </p>
        </section>
      ) : event.status === "published" ? (
        <p>
          <Link href={`/organizer/events/${event.id}/date`}>Move to a new date</Link>
          {" · "}
          <Link href={`/organizer/events/${event.id}/cancel`}>Cancel event</Link>
        </p>
      ) : null}
      {event.status === "published" ? (
        <p>
          <Link href={publicHref}>View public page</Link>
        </p>
      ) : (
        <p className="meta">Publish to get the public link.</p>
      )}
      {freeUsage?.runningOut ? (
        <section className="note note-warn" aria-labelledby="free-running">
          <h2 id="free-running">
            {freeUsage.used} of {freeUsage.allowance} free tickets used
          </h2>
          <p>When they run out, sign-ups stop. Add a pack to keep them open.</p>
          <p>
            <Link href={`/organizer/events/${event.id}/packs`}>Add a pack</Link>
          </p>
        </section>
      ) : null}
      <p className="mp-links">
        <Link href={`/organizer/events/${event.id}/getting-in`}>Getting in</Link>
        <Link href={`/organizer/events/${event.id}/ticket-qr`}>Ticket QR and Wallet</Link>
        <Link href={`/organizer/events/${event.id}/whatsapp`}>WhatsApp sales</Link>
        <Link href={`/organizer/events/${event.id}/share`}>Share kit</Link>
        <Link href={`/organizer/events/${event.id}/promoters`}>Promoter links</Link>
        <Link href={`/organizer/events/${event.id}/coupons`}>Coupons</Link>
        <Link href={`/organizer/events/${event.id}/coupons/new`}>New coupon</Link>
        <Link href={`/organizer/events/${event.id}/hosts`}>Hosts</Link>
        <Link href={`/organizer/events/${event.id}/gate/roles`}>What each role can do</Link>
        <Link href={`/organizer/events/${event.id}/lineup`}>Lineup and Good to know</Link>
        <Link href={`/organizer/events/${event.id}/dates`}>Dates and passes</Link>
        <Link href={`/organizer/events/${event.id}/featured`}>Get featured</Link>
      </p>
      <p>
        <Link href={`/organizer/events/${event.id}/dashboard`}>Dashboard</Link>
        {" · "}
        <Link href={`/organizer/events/${event.id}/tickets`}>Ticket types</Link>
        {" · "}
        <Link href={`/organizer/events/${event.id}/guests`}>Guest list</Link>
        {" · "}
        <Link href={`/organizer/events/${event.id}/sales`}>Sales</Link>
        {" · "}
        <Link href={`/organizer/events/${event.id}/gate`}>Gate</Link>
        {" · "}
        <Link href="/organizer/payouts">Payouts</Link>
      </p>
      <ul>
        {event.tiers.map((tier) => (
          <li key={tier.id}>
            {tier.name}: {tier.pricePesewas === 0 ? "Free" : formatCedis(tier.pricePesewas)} · {tier.quantity} tickets · admits {tier.admitsCount}
          </li>
        ))}
      </ul>
      <form action="/api/organizer" method="post">
        <input type="hidden" name="action" value="publish" />
        <input type="hidden" name="eventId" value={event.id} />
        <button className="btn btn-primary" type="submit">
          Publish
        </button>
      </form>
      <form className="form-stack" action="/api/organizer" method="post">
        <input type="hidden" name="action" value="visibility" />
        <input type="hidden" name="eventId" value={event.id} />
        <label>
          Who can see it
          <select name="visibility" defaultValue={event.visibility}>
            <option value="public">Public</option>
            <option value="private">Private link</option>
          </select>
        </label>
        <button className="btn btn-quiet" type="submit">
          Save visibility
        </button>
      </form>
      <form className="form-stack" action="/api/organizer" method="post" encType="multipart/form-data">
        <input type="hidden" name="action" value="poster" />
        <input type="hidden" name="eventId" value={event.id} />
        <label>
          Poster
          <input name="poster" type="file" accept="image/jpeg,image/png,image/webp" />
        </label>
        <p className="meta">The file is checked, then discarded. Storage is not configured, so a stand-in poster is used.</p>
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
                <input type="hidden" name="code" value={coupon.code} />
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
      <p>The first 100 free tickets are included. A pack is one payment: the pack price, the same booking fee as a ticket, and the payment fee. In local preview this is a labelled test and no money moves. Anywhere else it needs the Paystack test key.</p>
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
    </OrganiserChrome>
  );
}
