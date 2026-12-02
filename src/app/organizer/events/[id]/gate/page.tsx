import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";

import { OrganiserChrome } from "@/components/organizer/Chrome";
import { loadOrganiser } from "@/lib/organizer/actions";
import { localGateView } from "@/lib/scanner/gate-server";
import { checkedInCount, staffLinks } from "@/lib/scanner/memory";

const LONG_NAME = "A".repeat(60);

export default async function OrganiserGatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadOrganiser();
  const event = data.events.find((item) => item.id === id);
  const fromDb = id === "e-highlife" ? null : await localGateView(id).catch(() => null);
  if (!event && !fromDb) notFound();
  const title = event?.title ?? fromDb?.title ?? "Gate";
  const jar = await cookies();
  const raw = jar.get("gate_once")?.value;
  let created: { token?: string; code?: string; label?: string } | null = null;
  if (raw) {
    try {
      created = JSON.parse(raw) as { token?: string; code?: string; label?: string };
    } catch {
      created = null;
    }
  }
  const links = id === "e-highlife" ? staffLinks(id) : [];
  const count = id === "e-highlife" ? checkedInCount(id) : (fromDb?.checkedIn ?? 0);

  return (
    <OrganiserChrome title="Gate" wide>
      <p>
        <Link href={`/organizer/events/${id}`}>Back to {title}</Link>
      </p>
      <p>
        Checked in: <strong>{count}</strong>
      </p>
      {created?.code && created.token ? (
        <p role="status">
          Give {created.label} this link and code once. Link /gate/{created.token}. Code {created.code}.
        </p>
      ) : (
        <p>A new code is shown once, on this page, and is not put in the address.</p>
      )}
      <form className="form-stack" action="/api/organizer/gate" method="post">
        <input type="hidden" name="action" value="create" />
        <input type="hidden" name="eventId" value={id} />
        <label>
          Staff name
          <input name="label" defaultValue="Door" maxLength={80} />
        </label>
        <button className="btn btn-primary" type="submit">
          Create scanner link
        </button>
      </form>
      <ul>
        <li className="staff-row">
          <span>{LONG_NAME}</span>
          <span className="badge">Example</span>
        </li>
        {["Akosua Adwoa Ọkọ", "فاطمة", "王伟"].map((name) => (
          <li key={name} className="staff-row">
            <span>{name}</span>
          </li>
        ))}
        {links.map((link) => (
          <li key={link.id} className="staff-row">
            <span>
              {link.label}
              {link.revoked ? " · revoked" : ""}
            </span>
            <span>
              {link.revoked ? null : (
                <form action="/api/organizer/gate" method="post">
                  <input type="hidden" name="action" value="revoke" />
                  <input type="hidden" name="eventId" value={id} />
                  <input type="hidden" name="linkId" value={link.id} />
                  <button className="btn btn-quiet" type="submit">
                    Revoke
                  </button>
                </form>
              )}
              <form action="/api/organizer/gate" method="post">
                <input type="hidden" name="action" value="unlock" />
                <input type="hidden" name="eventId" value={id} />
                <input type="hidden" name="linkId" value={link.id} />
                <button className="btn btn-quiet" type="submit">
                  Unlock
                </button>
              </form>
            </span>
          </li>
        ))}
      </ul>
    </OrganiserChrome>
  );
}
