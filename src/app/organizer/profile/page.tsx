import Link from "next/link";

import { OrganizerGate } from "@/components/organizer/OrganizerGate";
import { ProfilePhotoField } from "@/components/organizer/ProfilePhotoField";
import { ProfileSignOut } from "@/components/organizer/ProfileSignOut";
import { PageChrome } from "@/components/shell/PageChrome";
import { loadOrganiser, noticeText } from "@/lib/organizer/actions";
import { greetingFirstName } from "@/lib/organizer/display-name";

export default async function OrganizerProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { notice } = await searchParams;
  const data = await loadOrganiser();
  if (!data.signedIn) {
    return (
      <PageChrome>
        <OrganizerGate returnTo="/organizer/profile" />
      </PageChrome>
    );
  }
  const name = (data.name || "").trim();
  const initial = (greetingFirstName(name) || name || "O").slice(0, 1).toUpperCase();
  const logoUrl = "logoUrl" in data ? data.logoUrl : null;
  return (
    <PageChrome signedIn accountName={name}>
      <main className="og-profile">
        <p>
          <Link href="/organizer">Back to organiser</Link>
        </p>
        <h1>Organiser profile</h1>
        {noticeText(notice) ? (
          <p
            className={notice === "photo-type" || notice === "photo-store" || notice === "organiser_setup_failed" ? "note note-danger" : "note note-ok"}
            role={notice === "photo-type" || notice === "photo-store" || notice === "organiser_setup_failed" ? "alert" : "status"}
          >
            {noticeText(notice)}
          </p>
        ) : null}
        <form action="/api/organizer" method="post" encType="multipart/form-data">
          <input type="hidden" name="action" value="avatar" />
          <ProfilePhotoField logoUrl={logoUrl} initial={initial} />
          <label className="og-profile-label">
            Display name
            <input className="ot-field" name="name" defaultValue={name} required minLength={2} maxLength={80} autoComplete="organization" />
          </label>
          <button className="ot-btn" type="submit">
            Save profile
          </button>
        </form>
        <nav className="og-profile-links" aria-label="Profile links">
          <Link href="/">Browse events / Homepage</Link>
          <Link href="/account">Account</Link>
          <ProfileSignOut />
        </nav>
      </main>
    </PageChrome>
  );
}
