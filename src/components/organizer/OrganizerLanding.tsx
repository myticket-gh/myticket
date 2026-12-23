import Link from "next/link";

const TILES = [
  { href: "/organizer/events", label: "My events", hint: "See sales, guests and drafts" },
  { href: "/organizer/events/new", label: "Create an event", hint: "Publish a free or paid event" },
  { href: "/organizer/get-paid", label: "Get paid", hint: "Verify payout details" },
  { href: "/organizer/payouts", label: "Payouts", hint: "Track money sent after events" },
  { href: "/organizer/featured", label: "Featured slots", hint: "Put an event at the top of Discover" },
] as const;

export function OrganizerLanding({
  name,
  notice,
  payoutReady,
}: {
  name: string;
  notice?: string;
  payoutReady: boolean;
}) {
  return (
    <main className="hm-gate hm-wrap">
      <p className="hm-gate-back">
        <Link href="/events">← Browse events</Link>
      </p>
      <div className="hm-gate-card hm-org-land">
        <h1>Your events</h1>
        {notice ? <p role="status">{notice}</p> : null}
        <p>{name ? `Host name: ${name}` : "Add the name guests should see."}</p>
        <form className="hm-org-form" action="/api/organizer" method="post">
          <input type="hidden" name="action" value="profile" />
          <label>
            Organiser name
            <input name="name" defaultValue={name} autoComplete="organization" required minLength={2} maxLength={80} />
          </label>
          <label>
            WhatsApp number
            <input name="whatsapp" autoComplete="tel" inputMode="tel" placeholder="024 000 0000" />
          </label>
          <button className="hm-btn" type="submit">
            Save profile
          </button>
        </form>
        <nav className="hm-org-tiles" aria-label="Organiser tools">
          {TILES.map((tile) => (
            <Link className="hm-org-tile" href={tile.href} key={tile.href}>
              <span className="hm-org-tile-label">{tile.label}</span>
              <span className="hm-org-tile-hint">{tile.hint}</span>
            </Link>
          ))}
        </nav>
        <p className="hm-gate-meta">
          {payoutReady ? "Get paid is ready for test payouts." : "Paid events stay unpublished until Get paid is verified."}
        </p>
      </div>
    </main>
  );
}
