"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { loadDateChangeSummary, moveEventDate, requestDateChangeCode } from "@/lib/organizer/date-change";

function eventIdFrom(params: ReturnType<typeof useParams>): string {
  const id = params.id;
  return typeof id === "string" ? id : "";
}

function maxStartValue(): string {
  const max = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
  const local = new Date(max.getTime() - max.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function DateChangeScreen() {
  const eventId = eventIdFrom(useParams());
  const leftQuery = useSearchParams().get("left");
  const [changesLeft, setChangesLeft] = useState(leftQuery === "0" ? 0 : 2);
  const [blocked, setBlocked] = useState(false);
  const [title, setTitle] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState("");
  const [moved, setMoved] = useState(false);

  useEffect(() => {
    if (!eventId) return;
    let current = true;
    void loadDateChangeSummary(eventId).then((loaded) => {
      if (!current || !loaded.ok) return;
      setTitle(loaded.title);
      setChangesLeft(loaded.changesLeft);
      setBlocked(loaded.blocked);
    });
    return () => {
      current = false;
    };
  }, [eventId]);

  const cancelHref = eventId ? `/organizer/events/${eventId}/cancel` : "/preview/cancel-event";
  if (changesLeft <= 0) {
    return (
      <main className="screen">
        <h1>No date changes left</h1>
        <p>This event has already moved twice. Moving it again is not available here.</p>
        <p>Refunds come out of the ticket money we hold for this event.</p>
        <p>
          <Link href={cancelHref}>Cancel event</Link>
        </p>
        <p>
          <Link href={eventId ? `/organizer/events/${eventId}` : "/organizer"}>Back</Link>
        </p>
      </main>
    );
  }

  const startDate = start ? new Date(start) : null;
  const endDate = end ? new Date(end) : null;
  const withinLimit = startDate ? startDate.getTime() <= Date.now() + 90 * 24 * 60 * 60 * 1000 && startDate.getTime() > Date.now() : false;
  const ready = /^\d{6}$/.test(code.trim()) && withinLimit && endDate !== null && startDate !== null && endDate.getTime() > startDate.getTime();

  return (
    <main className="screen">
      <h1>Move to a new date</h1>
      {title ? <p>{title}</p> : null}
      <p>Date changes left: {changesLeft} of 2</p>
      {blocked ? <p>Contact support</p> : null}
      <p>Buyers have 14 days to keep the ticket or get the ticket price back. A Mobile Money refund is within 14 working days. Fees are non-refundable.</p>
      <p>Refunds come out of the ticket money we hold for this event.</p>
      <p>Sales continue on the new date. Have staff open the gate link once they have signal, so the gate shows the new date.</p>
      {moved ? (
        <p role="status">The date has moved and buyers have been told.</p>
      ) : null}
      {notice ? <p role="status">{notice}</p> : null}
      <form
        className="form-stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (!eventId || !ready || blocked || !startDate || !endDate) return;
          void moveEventDate({
            eventId,
            code: code.trim(),
            startsAt: startDate.toISOString(),
            endsAt: endDate.toISOString(),
          }).then((result) => {
            if (result.error === "contact_support") {
              setBlocked(true);
              return;
            }
            if (result.error === "no_changes_left") {
              setChangesLeft(0);
              return;
            }
            if (!result.ok) {
              setNotice("The date was not moved. Check the code and the new date.");
              return;
            }
            if (typeof result.changesLeft === "number") setChangesLeft(result.changesLeft);
            setMoved(true);
          });
        }}
      >
        <label>
          New start
          <input
            type="datetime-local"
            value={start}
            max={maxStartValue()}
            onChange={(event) => setStart(event.target.value)}
            style={{ minHeight: 44, width: "100%", maxWidth: "100%" }}
          />
        </label>
        <label>
          New end
          <input
            type="datetime-local"
            value={end}
            onChange={(event) => setEnd(event.target.value)}
            style={{ minHeight: 44, width: "100%", maxWidth: "100%" }}
          />
        </label>
        <label>
          Email code
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            aria-label="Email code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            style={{ minHeight: 44, width: "100%", maxWidth: "100%" }}
          />
        </label>
        <p>
          <button
            type="button"
            style={{ minHeight: 44 }}
            disabled={!eventId || blocked}
            onClick={() => {
              if (!eventId) return;
              void requestDateChangeCode(eventId).then((result) => {
                setNotice(result.ok ? "We emailed you a code." : "A code could not be sent yet.");
              });
            }}
          >
            Email me a code
          </button>
        </p>
        <p>
          <button type="submit" style={{ minHeight: 44 }} disabled={!ready || blocked}>
            Move date and tell buyers
          </button>
        </p>
      </form>
    </main>
  );
}
