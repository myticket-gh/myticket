import { OrganizerGate } from "@/components/organizer/OrganizerGate";
import { CreateEventScreen } from "@/components/organizer/tools/Screens";
import { PageChrome } from "@/components/shell/PageChrome";
import { isLocalPreview, memoryStore } from "@/lib/checkout/memory";
import { organiserDisplayName } from "@/lib/organizer/display-name";
import { createClient, hasAuthCookie } from "@/lib/supabase/server";

const NOTICES: Record<string, string> = {
  needs_payout: "Paid events need Get paid before they can go live. Free events can publish now.",
  needs_fix: "The account name doesn't match the organiser name, so nothing was sent to Paystack.",
  organiser_setup_failed: "We couldn't set up your organiser account, so the event was not saved. Please try again.",
  "poster-stub": "Poster checked. File storage isn't configured, so a stand-in poster is shown instead.",
  "poster-type": "Use a JPG, PNG, or WebP poster under 5 MB.",
  "poster-store": "The poster could not be saved. Try again.",
  saved: "Saved.",
  draft_dates: "Nothing was saved. The event must end after it starts. Check the dates and times.",
  draft_details: "Nothing was saved. Enter an event name, a valid ticket price, and at least one ticket.",
};

async function loadNewEventOrganiser(): Promise<{ signedIn: false } | { signedIn: true; name: string }> {
  if (isLocalPreview()) {
    return { signedIn: true, name: memoryStore().organiser.name || "Organiser" };
  }
  // Fast-path signed-out visitors with zero Supabase client instantiation or network I/O.
  if (!(await hasAuthCookie())) {
    return { signedIn: false };
  }
  try {
    const supabase = await createClient();
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) return { signedIn: false };

    const { data: orgs } = await supabase
      .from("organizers")
      .select("display_name")
      .limit(1);
    const orgName = orgs?.[0]?.display_name;
    if (orgName) return { signedIn: true, name: orgName };

    const { data: profile } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("user_id", user.user.id)
      .maybeSingle();
    const name = organiserDisplayName({
      profileName: profile?.display_name ?? null,
      email: user.user.email ?? null,
    });
    return { signedIn: true, name: name || "Organiser" };
  } catch {
    return { signedIn: false };
  }
}

export default async function NewEvent({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const [{ notice }, data] = await Promise.all([searchParams, loadNewEventOrganiser()]);
  if (!data.signedIn) {
    return (
      <PageChrome>
        <OrganizerGate title="Create an event" returnTo="/organizer/events/new" />
      </PageChrome>
    );
  }
  return (
    <CreateEventScreen
      live
      organiserName={data.name}
      viewHref="/organizer"
      notice={notice ? (NOTICES[notice] ?? null) : null}
      freeHref="/organizer/events/new/free"
      datesHref="/organizer/events/new/dates"
    />
  );
}
