"use client";

import { useState } from "react";

import { CalendarLinks } from "@/components/date-change/CalendarLinks";
import { chooseDateChange } from "@/lib/organizer/date-change";
import { DATE_CHANGE_BUYER_MESSAGE } from "@/lib/payments/refund-copy";

export function DateChoice({
  ticketIds = [],
  title = "Your event",
  startsAt = "",
  endsAt = "",
  venue = "",
}: {
  ticketIds?: string[];
  title?: string;
  startsAt?: string;
  endsAt?: string;
  venue?: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState<"keep" | "refund" | null>(null);
  const [recorded, setRecorded] = useState(false);
  const [notice, setNotice] = useState("");

  async function choose(choice: "keep" | "refund") {
    if (ticketIds.length === 0) {
      setDone(choice);
      return;
    }
    const result = await chooseDateChange(ticketIds, choice);
    if (!result.ok) {
      setNotice(
        result.error === "nothing_to_refund"
          ? "There is nothing to refund on this ticket."
          : result.error === "choice_closed"
            ? "That choice is closed."
            : result.error === "config_missing"
              ? "Payments are not configured yet, so this refund can't be sent."
              : "That choice could not be saved.",
      );
      return;
    }
    setRecorded(Boolean(result.recorded));
    setDone(choice);
  }

  if (done === "keep") {
    return (
      <main className="screen">
        <h1>Your ticket is kept</h1>
        <p>The same QR works on the new date. Do nothing else.</p>
        <CalendarLinks title={title} startsAt={startsAt} endsAt={endsAt} venue={venue} />
      </main>
    );
  }

  if (done === "refund") {
    return (
      <main className="screen">
        <h1>Refund requested</h1>
        {recorded ? <p>{DATE_CHANGE_BUYER_MESSAGE}</p> : null}
      </main>
    );
  }

  return (
    <main className="screen">
      <h1>Keep your ticket or get the ticket price back</h1>
      <p>You have 14 days to keep your ticket or ask for the ticket price back. Do nothing and your ticket works on the new date. Fees are non-refundable.</p>
      {ticketIds.length > 0 ? (
        <ul>
          {ticketIds.map((id) => (
            <li key={id} data-ticket-id={id}>
              Your ticket
            </li>
          ))}
        </ul>
      ) : null}
      {notice ? (
        <p role="status">{notice}</p>
      ) : null}
      <p>
        <button type="button" style={{ minHeight: 44 }} onClick={() => void choose("keep")}>
          Keep my ticket
        </button>
      </p>
      {confirming ? (
        <p>
          <button type="button" style={{ minHeight: 44 }} onClick={() => void choose("refund")}>
            Confirm refund
          </button>
        </p>
      ) : (
        <p>
          <button type="button" style={{ minHeight: 44 }} onClick={() => setConfirming(true)}>
            Refund this ticket
          </button>
        </p>
      )}
    </main>
  );
}
