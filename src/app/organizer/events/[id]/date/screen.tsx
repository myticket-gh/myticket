"use client";

import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { DateBlockedScreen, DateMoveScreen } from "@/components/organizer/hub/Screens";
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

function untilLabel(): string {
  return new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function refundByLabel(): string {
  return new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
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

  const manageHref = eventId ? `/organizer/events/${eventId}` : "/organizer";
  const cancelHref = eventId ? `/organizer/events/${eventId}/cancel` : "/preview/cancel-event";
  if (changesLeft <= 0) {
    return (
      <DateBlockedScreen
        organiserName="Organiser"
        backHref={manageHref}
        cancelHref={cancelHref}
        manageHref={manageHref}
        subtitle={title ? `${title}` : "This event"}
        dayLabel="the current date"
      />
    );
  }

  const startDate = start ? new Date(start) : null;
  const endDate = end ? new Date(end) : null;
  const withinLimit = startDate ? startDate.getTime() <= Date.now() + 90 * 24 * 60 * 60 * 1000 && startDate.getTime() > Date.now() : false;
  const ready = /^\d{6}$/.test(code.trim()) && withinLimit && endDate !== null && startDate !== null && endDate.getTime() > startDate.getTime();

  return (
    <DateMoveScreen
      organiserName="Organiser"
      backHref={manageHref}
      subtitle={title ? `${title}` : "Pick a new start and end"}
      changesLeft={changesLeft}
      startLabel=""
      endLabel=""
      untilLabel={untilLabel()}
      buyers={0}
      refundBy={refundByLabel()}
      actionDisabled={!ready || blocked}
      liveFields={
        <form
          id="hb-date"
          onSubmit={(event) => {
            event.preventDefault();
            if (!eventId || !ready || blocked || !startDate || !endDate) return;
            void moveEventDate({
              eventId,
              code: code.trim(),
              startsAt: start,
              endsAt: end,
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
          {blocked ? <p>Contact support</p> : null}
          <label className="hb-label" htmlFor="new-start">
            New start
          </label>
          <input className="hb-field" id="new-start" type="datetime-local" value={start} max={maxStartValue()} onChange={(event) => setStart(event.target.value)} />
          <p className="hb-fine">Pick a date up to {untilLabel()} (90 days from today). Later dates can&apos;t be picked.</p>
          <label className="hb-label" htmlFor="new-end">
            New end
          </label>
          <input className="hb-field" id="new-end" type="datetime-local" value={end} onChange={(event) => setEnd(event.target.value)} />
          <label className="hb-label" htmlFor="date-code">
            Email code
          </label>
          <input
            className="hb-field"
            id="date-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            aria-label="Email code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
          <p>
            <button
              className="hb-soft"
              type="button"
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
          {moved ? <p role="status">The date has moved and buyers have been told.</p> : null}
          {notice ? <p role="status">{notice}</p> : null}
          <button className="hb-btn" type="submit" disabled={!ready || blocked} hidden>
            Move date and tell buyers
          </button>
        </form>
      }
    />
  );
}
