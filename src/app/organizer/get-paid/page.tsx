import { OrganiserChrome } from "@/components/organizer/Chrome";
import { loadOrganiser } from "@/lib/organizer/actions";

export default async function GetPaid({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const data = await loadOrganiser();
  return (
    <OrganiserChrome title="Get paid" notice={notice}>
      <p>Test mode only. This saves a Paystack test recipient. It does not send money.</p>
      <p className="meta">
        The account name is checked against the organiser name. A Ghana Card check is not available yet.
      </p>
      {"name" in data ? <p>Organiser name: {data.name || "Not set"}</p> : null}
      {"recipientStatus" in data && data.recipientStatus ? <p>Status: {data.recipientStatus}</p> : null}
      <form className="form-stack" action="/api/organizer" method="post">
        <input type="hidden" name="action" value="recipient" />
        <label>
          Account name
          <input name="accountName" required autoComplete="name" defaultValue={"name" in data ? data.name : ""} />
        </label>
        <fieldset>
          <legend>Network</legend>
          <label className="choice">
            <input type="radio" name="network" value="mtn" defaultChecked /> MTN
          </label>
          <label className="choice">
            <input type="radio" name="network" value="telecel" /> Telecel
          </label>
          <label className="choice">
            <input type="radio" name="network" value="at" /> AT Money
          </label>
        </fieldset>
        <label>
          Mobile Money number
          <input name="accountNumber" required inputMode="tel" autoComplete="tel" placeholder="024 000 0000" />
        </label>
        <button className="btn btn-primary" type="submit">
          Save test recipient
        </button>
      </form>
    </OrganiserChrome>
  );
}
