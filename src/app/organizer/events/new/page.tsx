import Link from "next/link";

import { OrganiserChrome } from "@/components/organizer/Chrome";

export default async function NewEvent({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  return (
    <OrganiserChrome title="Create an event" notice={notice}>
      <form className="form-stack" action="/api/organizer" method="post">
        <input type="hidden" name="action" value="event" />
        <label>
          Event name
          <input name="title" required maxLength={80} defaultValue="Listening night" />
        </label>
        <label>
          Venue
          <input name="venue" required maxLength={80} defaultValue="Pavilion, Accra" />
        </label>
        <label>
          Starts
          <input name="starts" type="datetime-local" required defaultValue="2027-03-20T19:00" />
        </label>
        <label>
          Ends
          <input name="ends" type="datetime-local" required defaultValue="2027-03-20T23:00" />
        </label>
        <label>
          Description
          <textarea name="description" rows={3} maxLength={400} defaultValue="An evening listening session." />
        </label>
        <label>
          Who can see it
          <select name="visibility" defaultValue="public">
            <option value="public">Public</option>
            <option value="private">Private link</option>
          </select>
        </label>
        <label>
          Ticket name
          <input name="tier" required defaultValue="General" />
        </label>
        <label>
          Price in cedis
          <input name="price" inputMode="decimal" required defaultValue="100" aria-describedby="price-hint" />
        </label>
        <p id="price-hint" className="meta">
          Use 0 for a free ticket. Guests see the all-in price, including fees.
        </p>
        <label>
          Quantity
          <input name="quantity" inputMode="numeric" required defaultValue="50" />
        </label>
        <label>
          People admitted by one ticket
          <input name="admits" inputMode="numeric" required defaultValue="1" min={1} max={10} />
        </label>
        <button className="btn btn-primary" type="submit">
          Save draft
        </button>
      </form>
      <p>
        <Link href="/organizer/events/new/dates">Dates and passes</Link>
      </p>
    </OrganiserChrome>
  );
}
