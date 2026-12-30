import Link from "next/link";
import { ProfileAvatar } from "@/components/organizer/ProfileAvatar";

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
  drafts = [],
  logoUrl = null,
}: {
  name: string;
  logoUrl?: string | null;
  notice?: string;
  payoutReady: boolean;
  drafts?: { id: string; title: string; editHref: string }[];
}) {
  return (
    <main className="hm-gate hm-wrap">
      <p className="hm-gate-back">
        <Link href="/">Home</Link>
        {" · "}
        <Link href="/events">Browse events</Link>
      </p>
      <div className="hm-gate-card hm-org-land">
        <div className="og-profile-head">
          <h1>Your events</h1>
          <ProfileAvatar initial={(name || "O").slice(0, 1)} logoUrl={logoUrl} />
        </div>
        {notice ? <p role="status">{notice}</p> : null}
        <section className="hm-org-drafts" aria-labelledby="org-drafts-title">
          <h2 id="org-drafts-title">Drafts{drafts.length ? " · " + drafts.length : ""}</h2>
          {drafts.length === 0 ? (
            <p>No drafts yet. Save an event and it will show up here.</p>
          ) : (
            <ul>
              {drafts.map((draft) => (
                <li key={draft.id}>
                  <span>{draft.title}</span>
                  <Link className="hm-btn" href={draft.editHref}>
                    Continue editing
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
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
