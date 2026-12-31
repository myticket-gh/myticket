"use client";

import { useMemo, useState } from "react";

import {
  allInParts,
  cedisField,
  formatClock,
  formatSalesDay,
  highlightTierId,
  statusLabel,
  tierDetail,
  tierStatus,
  type TierView,
} from "@/lib/organizer/frame-model";

import { BackButton, CloseButton, OrganiserShell } from "./Shell";

export function TicketsScreen({
  live,
  eventId,
  backHref,
  doneHref,
  publicHref,
  organiserName,
  tiers,
  startEditing,
  periodsStored,
  notice,
  nowIso,
}: {
  live: boolean;
  eventId: string;
  backHref: string;
  doneHref: string;
  publicHref: string;
  organiserName: string;
  tiers: TierView[];
  startEditing: string | null;
  periodsStored: boolean;
  notice: string | null;
  nowIso: string;
}) {
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const [editing, setEditing] = useState<string | null>(startEditing);
  const [selected, setSelected] = useState<string | null>(highlightTierId(tiers, now));
  const highlighted = tiers.find((tier) => tierStatus(tier, now) === "on_sale") ?? tiers[0];
  const draft = editing && editing !== "new" ? tiers.find((tier) => tier.id === editing) ?? null : null;

  return (
    <OrganiserShell organiserName={organiserName} viewHref={publicHref}>
      <div className="og-stage" inert={editing ? true : undefined}>
        <div className="og-bar">
          <BackButton href={backHref} />
          <h1>Tickets</h1>
          {editing ? (
            <span className="og-done" aria-hidden="true" />
          ) : (
            <a className="og-done" href={doneHref}>
              Done
            </a>
          )}
        </div>
        <p className="og-lead">Each type can open and close on its own dates.</p>
        {notice ? (
          <p className="og-status" role="status">
            {notice}
          </p>
        ) : null}
        <ul className="og-list">
          {tiers.map((tier) => {
            const status = tierStatus(tier, now);
            const on = tier.id === selected;
            return (
              <li key={tier.id}>
                <button
                  className={on ? "og-card is-selected" : "og-card"}
                  type="button"
                  onClick={() => {
                    setSelected(tier.id);
                    setEditing(tier.id);
                  }}
                >
                  <span className="og-tier-copy">
                    <strong>{tier.name}</strong>
                    <span className="og-meta">{tierDetail(tier, now)}</span>
                  </span>
                  <span className="og-side">
                    <span className="og-price">{cedisPrice(tier.pricePesewas)}</span>
                    <span className={`og-badge og-badge-${status}`}>{statusLabel(status)}</span>
                  </span>
                </button>
                {live && tiers.length > 1 ? (
                  <form action={live ? "/api/organizer" : undefined} method="post" className="og-tier-remove">
                    <input type="hidden" name="action" value="delete-tier" />
                    <input type="hidden" name="eventId" value={eventId} />
                    <input type="hidden" name="tierId" value={tier.id} />
                    <button className="og-remove" type="submit" aria-label={"Remove " + tier.name}>
                      Remove
                    </button>
                  </form>
                ) : null}
              </li>
            );
          })}
        </ul>
        <button className="og-add" type="button" onClick={() => setEditing("new")}>
          <PlusMark /> Add a ticket type
        </button>
        {highlighted ? <FeeNote tier={highlighted} /> : null}
        {!periodsStored ? (
          <p className="og-gap">Sales periods, hide-after-close and max per order are not stored until the database update is applied.</p>
        ) : null}
      </div>
      {editing ? (
        <>
          <button className="og-scrim" type="button" aria-label="Close ticket type" onClick={() => setEditing(null)} />
          <section className="og-sheet" role="dialog" aria-modal="true" aria-labelledby="og-tier-title">
            <div className="og-grab" />
            <div className="og-sheet-head">
              <h2 id="og-tier-title">{draft?.name ?? "New ticket type"}</h2>
              <CloseButton onClick={() => setEditing(null)} />
            </div>
            <TierForm live={live} eventId={eventId} tier={draft} periodsStored={periodsStored} />
          </section>
        </>
      ) : null}
    </OrganiserShell>
  );
}

function FeeNote({ tier }: { tier: TierView }) {
  const parts = allInParts(tier);
  return (
    <p className="og-fee">
      {parts.lead.replace("all-in", "all\u2011in")} <strong>{parts.price}</strong>.
    </p>
  );
}

function PlusMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 4.5v15M4.5 12h15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function cedisPrice(pesewas: number): string {
  const cedis = Math.floor(pesewas / 100).toLocaleString("en-GB");
  const rest = String(pesewas % 100).padStart(2, "0");
  return `GH¢\u00a0${cedis}.${rest}`;
}

function TierForm({
  live,
  eventId,
  tier,
  periodsStored,
}: {
  live: boolean;
  eventId: string;
  tier: TierView | null;
  periodsStored: boolean;
}) {
  const quantity = tier ? (tier.formQuantity ?? tier.quantity) : "";
  const opens = tier?.salesOpensAt ?? "";
  const closes = tier?.salesClosesAt ?? "";
  const year = opens ? new Date(opens).getUTCFullYear() : new Date().getUTCFullYear();
  return (
    <form action={live ? "/api/organizer" : undefined} method="post">
      {live ? (
        <>
          <input type="hidden" name="action" value="save-tier" />
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="tierId" value={tier?.id ?? ""} />
          <input type="hidden" name="year" value={year} />
          <input type="hidden" name="periodsStored" value={periodsStored ? "1" : "0"} />
        </>
      ) : null}
      <div className="og-fields">
        <label>
          Name
          <input name="name" required maxLength={60} defaultValue={tier?.name ?? ""} />
        </label>
        <label>
          Price
          <span className="og-price-field">
            <span>GH¢</span>
            <input name="price" inputMode="decimal" required defaultValue={tier ? cedisField(tier.pricePesewas) : ""} />
          </span>
        </label>
        <label className="og-span">
          How many
          <input name="quantity" inputMode="numeric" required defaultValue={quantity} />
        </label>
      </div>
      <div className="og-period">
        <h3>Sales period</h3>
        <div className="og-when">
          <span>Opens</span>
          <input name="opensDay" aria-label="Opens on" defaultValue={opens ? formatSalesDay(opens) : ""} />
          <input name="opensTime" aria-label="Opens at" defaultValue={opens ? formatClock(opens) : ""} />
        </div>
        <div className="og-when">
          <span>Closes</span>
          <input className="is-marked" name="closesDay" aria-label="Closes on" defaultValue={closes ? formatSalesDay(closes) : ""} />
          <input className="is-marked" name="closesTime" aria-label="Closes at" defaultValue={closes ? formatClock(closes) : ""} />
        </div>
      </div>
      <label className="og-switch">
        Hide after it closes
        <input type="checkbox" name="hideAfterClose" defaultChecked={tier?.hideAfterClose ?? false} />
        <span className="og-switch-ui" />
      </label>
      <label className="og-max">
        <span>
          Max per order
          <small>Stops bulk buying</small>
        </span>
        <input name="maxPerOrder" inputMode="numeric" defaultValue={tier?.maxPerOrder ?? ""} aria-label="Max per order" />
      </label>
      <button className="og-save" type={live ? "submit" : "button"}>
        Save ticket type
      </button>
    </form>
  );
}
