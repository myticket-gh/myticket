"use client";

import { useState } from "react";

import { CalendarLinks } from "@/components/date-change/CalendarLinks";
import { DateChangeChoiceView, DateChangeDone } from "@/components/date-change/DateChangeScreens";
import { chooseDateChange } from "@/lib/organizer/date-change";
import { DATE_CHANGE_BUYER_MESSAGE } from "@/lib/payments/refund-copy";
import "@/styles/date-change.css";

function formatWhen(startsAt: string): string {
  if (!startsAt) return "General · now Sat 9 Jan 2027 · 4 PM";
  const date = new Date(startsAt);
  if (Number.isNaN(date.getTime())) return "General · now Sat 9 Jan 2027 · 4 PM";
  const day = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Accra",
  }).format(date);
  const time = new Intl.DateTimeFormat("en-GB", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Africa/Accra",
  }).format(date);
  return `General · now ${day} · ${time}`;
}

export function DateChoice({
  ticketIds = [],
  title = "Your event",
  startsAt = "",
  endsAt = "",
  venue = "",
  look = "legacy",
  ticketHref = "/find",
  receiptHref = "/find",
}: {
  ticketIds?: string[];
  title?: string;
  startsAt?: string;
  endsAt?: string;
  venue?: string;
  look?: "legacy" | "frame";
  ticketHref?: string;
  receiptHref?: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [selected, setSelected] = useState<"keep" | "refund">("keep");
  const [done, setDone] = useState<"keep" | "refund" | null>(null);
  const [recorded, setRecorded] = useState(false);
  const [notice, setNotice] = useState("");
  const [calendarOpen, setCalendarOpen] = useState(false);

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

  if (look === "frame") {
    if (done === "keep") {
      return (
        <DateChangeDone
          kind="keep"
          primaryHref={ticketHref}
          onSecondary={() => setCalendarOpen(true)}
          extra={calendarOpen ? <CalendarLinks title={title} startsAt={startsAt} endsAt={endsAt} venue={venue} /> : null}
        />
      );
    }
    if (done === "refund") {
      return <DateChangeDone kind="refund" primaryHref="/" secondaryHref={receiptHref} />;
    }
    return (
      <DateChangeChoiceView
        selected={selected}
        onSelect={setSelected}
        onConfirm={() => void choose(selected)}
        notice={notice}
        ticketIds={ticketIds}
        title={title === "Your event" ? "Accra Sunset Sessions" : title}
        when={formatWhen(startsAt)}
      />
    );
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
