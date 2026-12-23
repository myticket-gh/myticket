import Link from "next/link";

import { OrganizerGate } from "@/components/organizer/OrganizerGate";
import { StartScreen } from "@/components/organizer/hub/Screens";
import { PageChrome } from "@/components/shell/PageChrome";
import { loadOrganiser } from "@/lib/organizer/actions";

export default async function OrganiserHome({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const data = await loadOrganiser();
  if (!data.signedIn) {
    return (
      <PageChrome>
        <OrganizerGate returnTo="/organizer" />
      </PageChrome>
    );
  }
  if (data.events.length === 0) {
    const name = data.name || "Kwesi";
    const first = name.split(/\s+/)[0] ?? "Kwesi";
    return <StartScreen organiserName={name} firstName={first} initial={first.slice(0, 1).toUpperCase()} />;
  }
  return (
    <PageChrome signedIn accountName={data.name}>
      <main className="hm-gate hm-wrap">
        <p className="hm-gate-back">
          <Link href="/">← Back</Link>
        </p>
        <div className="hm-gate-card">
          <h1>Your events</h1>
          {notice ? <p role="status">{notice}</p> : null}
          <p>{data.name ? `Host name: ${data.name}` : "Add the name guests should see."}</p>
          <form className="form-stack" action="/api/organizer" method="post">
            <input type="hidden" name="action" value="profile" />
            <label>
              Organiser name
              <input name="name" defaultValue={data.name} autoComplete="organization" required minLength={2} maxLength={80} />
            </label>
            <label>
              WhatsApp number
              <input name="whatsapp" autoComplete="tel" inputMode="tel" placeholder="024 000 0000" />
            </label>
            <button className="hm-btn" type="submit">
              Save profile
            </button>
          </form>
          <ul className="hm-gate-links">
            <li>
              <Link href="/organizer/events">My events</Link>
            </li>
            <li>
              <Link href="/organizer/events/new">Create an event</Link>
            </li>
            <li>
              <Link href="/organizer/get-paid">Get paid</Link>
            </li>
            <li>
              <Link href="/organizer/payouts">Payouts</Link>
            </li>
            <li>
              <Link href="/organizer/featured">Featured slots</Link>
            </li>
          </ul>
          <p className="hm-gate-meta">{data.payoutReady ? "Get paid is ready for test payouts." : "Paid events stay unpublished until Get paid is verified."}</p>
        </div>
      </main>
    </PageChrome>
  );
}
