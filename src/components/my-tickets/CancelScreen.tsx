"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { BackIcon, ShareIcon } from "@/components/ticket/icons";
import { cancelFreeRegistration } from "@/lib/tickets/cancel-registration";
import type { CancelView } from "@/lib/tickets/my-tickets";

import { CalendarIcon } from "./icons";
import { PosterMark } from "./PosterMark";

export function CancelScreen({ model }: { model: CancelView }) {
  const router = useRouter();
  const dangerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    if (open) dangerRef.current?.focus();
  }, [open]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (model.live) router.push(model.keepHref);
      else setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [model.keepHref, model.live, router]);

  async function share() {
    const url = model.shareUrl;
    if (navigator.share) {
      try {
        await navigator.share({ title: model.title, url });
        return;
      } catch {
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      /* The ticket link stays on the page. */
    }
  }

  return (
    <>
      <div className="mtk-wrap mtk-wrap-mid">
        <div className="mtk-bar">
          <a className="mtk-icon" href={model.backHref} aria-label="Back">
            <BackIcon size={20} />
          </a>
          <h1>Your ticket</h1>
          <span className="mtk-icon-spacer" />
        </div>
        <div className="mtk-body">
          <article className="mtk-pass">
            <PosterMark tone={model.poster} label={model.posterLabel} size="banner" />
            <div className="mtk-pass-copy">
              <h2>{model.title}</h2>
              <p className="mtk-muted">{model.whenLine}</p>
              {model.qrSvg ? (
                <div className="mtk-qr" dangerouslySetInnerHTML={{ __html: model.qrSvg }} />
              ) : null}
            </div>
          </article>
          <div className="mtk-pair">
            {model.calendarHref ? (
              <a className="mtk-btn mtk-btn-quiet mtk-btn-sm" href={model.calendarHref}>
                <CalendarIcon />
                Add to calendar
              </a>
            ) : (
              <button type="button" className="mtk-btn mtk-btn-quiet mtk-btn-sm">
                <CalendarIcon />
                Add to calendar
              </button>
            )}
            <button type="button" className="mtk-btn mtk-btn-quiet mtk-btn-sm" onClick={() => void share()}>
              <ShareIcon size={16} />
              Share
            </button>
          </div>
          <button type="button" className="mtk-cancel-link" onClick={() => setOpen(true)}>
            Can&apos;t make it? Cancel registration
          </button>
        </div>
      </div>
      {open ? (
        <div className="mtk-scrim">
          <div role="dialog" aria-modal="true" aria-labelledby="mtk-give-up" className="mtk-dialog">
            <h2 id="mtk-give-up">Give up your spot?</h2>
            <p>
              Your free ticket for {model.title} will stop working and your spot goes to someone on the waitlist. You
              can register again if spots are still open.
            </p>
            {model.error ? <p className="mtk-error">This registration could not be cancelled.</p> : null}
            {model.live ? (
              <form action={cancelFreeRegistration}>
                <input type="hidden" name="reference" value={model.reference} />
                <button ref={dangerRef} className="mtk-btn mtk-btn-danger" type="submit">
                  Cancel my registration
                </button>
              </form>
            ) : (
              <button ref={dangerRef} type="button" className="mtk-btn mtk-btn-danger">
                Cancel my registration
              </button>
            )}
            <button
              type="button"
              className="mtk-btn mtk-btn-quiet"
              onClick={() => {
                if (model.live) router.push(model.keepHref);
                else setOpen(false);
              }}
            >
              Keep my ticket
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
