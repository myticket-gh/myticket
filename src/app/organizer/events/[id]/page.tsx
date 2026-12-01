import Link from "next/link";
import { notFound } from "next/navigation";

import { OrganiserChrome } from "@/components/organizer/Chrome";
import { formatCedis } from "@/lib/fees/quote";
import { loadCoupons, loadOrganiser } from "@/lib/organizer/actions";

const PACKS = [
  { size: 50, price: "GH¢\u00a025.50" },
  { size: 100, price: "GH¢\u00a050.99" },
  { size: 150, price: "GH¢\u00a076.49" },
  { size: 250, price: "GH¢\u00a0127.49" },
];

export default async function EventEditor({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { id } = await params;
  const { notice } = await searchParams;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  if (!event) notFound();
  const coupons = await loadCoupons(id);
  const publicHref = event.visibility === "private" && event.privateKey ? `/e/${event.slug}?k=${event.privateKey}` : `/e/${event.slug}`;

  return (
    <OrganiserChrome title={event.title} notice={notice}>
      {event.isExample ? <p className="badge">Example</p> : null}
      <p>
        {event.status} · {event.visibility}
      </p>
      {event.status === "published" ? (
        <p>
          <Link href={publicHref}>View public page</Link>
        </p>
      ) : (
        <p className="meta">Publish to get the public link.</p>
      )}
      <p>
        <Link href={`/organizer/events/${event.id}/sales`}>Sales</Link>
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
        <p className="meta">The file is checked, then discarded. Storage is not configured, so the example poster is used.</p>
        <button className="btn btn-quiet" type="submit">
          Upload poster
        </button>
      </form>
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
        <button className="btn btn-quiet" type="submit">
          Save coupon
        </button>
      </form>
      <h2>Free ticket packs</h2>
      <p>The first 100 free tickets are included. Extra packs are not for sale in this version.</p>
      <ul>
        {PACKS.map((pack) => (
          <li key={pack.size}>
            {pack.size} tickets · {pack.price} all in
          </li>
        ))}
      </ul>
    </OrganiserChrome>
  );
}
