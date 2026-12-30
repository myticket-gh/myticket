"use client";

import Link from "next/link";

import { useEffect, useState } from "react";

import { stepBackOrFallback } from "@/lib/nav/step-back";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { eventIcsHref, googleCalendarHref, outlookCalendarHref } from "@/lib/events/calendar";

import { BellIcon, CalIcon, ChevronIcon, DotsIcon, HeartIcon, ShareIcon, BackIcon } from "./icons";

const SAVE_PREFIX = "myticket-saved-event:";

export function PosterMore() {
  return (
    <button
      type="button"
      className="ev-float"
      aria-label="More"
      onClick={() => {
        document.getElementById("ev-share")?.click();
      }}
    >
      <DotsIcon />
    </button>
  );
}

export function EventActions({
  title,
  slug,
  startsAt,
  endsAt,
  venue,
  whenLabel,
}: {
  title: string;
  slug: string;
  startsAt: string;
  endsAt: string;
  venue: string;
  whenLabel: string;
}) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState(`https://myticket.gh/e/${slug}`);
  const file = startsAt ? eventIcsHref({ title, startsAt, endsAt, venue }) : "";
  const google = startsAt ? googleCalendarHref({ title, startsAt, endsAt, venue }) : "";
  const outlook = startsAt ? outlookCalendarHref({ title, startsAt, endsAt, venue }) : "";
  const shareText = `${title} ${url}`;

  useEffect(() => {
    setUrl(`${window.location.origin}/e/${slug}`);
    setSaved(window.localStorage.getItem(`${SAVE_PREFIX}${slug}`) === "1");
  }, [slug]);

  function toggleSaved() {
    const next = !saved;
    setSaved(next);
    if (next) window.localStorage.setItem(`${SAVE_PREFIX}${slug}`, "1");
    else window.localStorage.removeItem(`${SAVE_PREFIX}${slug}`);
  }

  return (
    <div className="ev-actions-wrap">
      <div className="ev-acts">
        {startsAt ? (
          <button type="button" className="ev-act ev-act-cal" onClick={() => setCalendarOpen(true)}>
            <span className="ev-act-icon">
              <CalIcon />
            </span>
            <span className="ev-act-short">Calendar</span>
            <span className="ev-act-long">Add to calendar</span>
          </button>
        ) : null}
        <button type="button" className="ev-act ev-act-share" id="ev-share" onClick={() => setShareOpen(true)}>
          <span className="ev-act-icon">
            <ShareIcon />
          </span>
          <span>Share</span>
        </button>
        <button type="button" className="ev-act ev-act-save" aria-pressed={saved} onClick={toggleSaved}>
          <span className="ev-act-icon">
            <HeartIcon filled={saved} />
          </span>
          <span>{saved ? "Saved" : "Save"}</span>
        </button>
      </div>
      {startsAt ? (
        <BottomSheet
          className="ev-cal-sheet"
          open={calendarOpen}
          onClose={() => setCalendarOpen(false)}
          title="Add to calendar"
        >
          {whenLabel ? <p className="ev-cal-when">{whenLabel}{venue ? ` · ${venue}` : ""}</p> : null}
          <div className="ev-cal-list">
            <a className="ev-cal-opt" href={file} download="event.ics">
              <span className="ev-cal-tile ev-cal-apple">
                <CalIcon />
              </span>
              <span className="ev-cal-copy">
                <span className="ev-cal-name">Apple Calendar</span>
                <span className="ev-cal-sub ev-cal-sub-phone">Opens Calendar on this iPhone</span>
                <span className="ev-cal-sub ev-cal-sub-desk">Downloads a calendar file (.ics) for Apple Calendar or Outlook</span>
              </span>
              <ChevronIcon />
            </a>
            <a className="ev-cal-opt" href={google} target="_blank" rel="noreferrer">
              <span className="ev-cal-tile ev-cal-google">G</span>
              <span className="ev-cal-copy">
                <span className="ev-cal-name">Google Calendar</span>
                <span className="ev-cal-sub">Opens in your Google account</span>
              </span>
              <ChevronIcon />
            </a>
            <a className="ev-cal-opt" href={outlook} target="_blank" rel="noreferrer">
              <span className="ev-cal-tile ev-cal-outlook">O</span>
              <span className="ev-cal-copy">
                <span className="ev-cal-name">Outlook</span>
                <span className="ev-cal-sub">Outlook.com or Office 365</span>
              </span>
              <ChevronIcon />
            </a>
            <a className="ev-cal-opt" href={file} download="event.ics">
              <span className="ev-cal-tile ev-cal-ics">.ics</span>
              <span className="ev-cal-copy">
                <span className="ev-cal-name">Download .ics file</span>
                <span className="ev-cal-sub">Works with any calendar app</span>
              </span>
              <ChevronIcon />
            </a>
          </div>
          <p className="ev-cal-note">
            <BellIcon />
            <span>Includes a reminder 3 hours before. Your ticket page has the same button.</span>
          </p>
        </BottomSheet>
      ) : null}
      <BottomSheet open={shareOpen} onClose={() => setShareOpen(false)} title="Share">
        <div className="ev-cal-list">
          <a className="ev-cal-opt" href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noreferrer">
            <span className="ev-cal-copy">
              <span className="ev-cal-name">WhatsApp</span>
              <span className="ev-cal-sub">Send the event link</span>
            </span>
            <ChevronIcon />
          </a>
          <Button
            variant="secondary"
            onClick={() => {
              void navigator.clipboard.writeText(url).then(() => setCopied(true));
            }}
          >
            Copy link
          </Button>
          {copied ? (
            <p className="ev-muted" role="status">
              Link copied.
            </p>
          ) : null}
        </div>
      </BottomSheet>
    </div>
  );
}

export function PosterBack() {
  return (
    <Link
      className="ev-float"
      href="/"
      aria-label="Back"
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        stepBackOrFallback("/");
      }}
    >
      <BackIcon />
    </Link>
  );
}
