"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import { formatCedis } from "@/lib/fees/quote";
import { cancelOwnedEvent, loadCancelSummary, requestCancelCode, type CancelDecision } from "@/lib/organizer/cancel-event";

function eventIdFrom(params: ReturnType<typeof useParams>): string {
  const id = params.id;
  return typeof id === "string" ? id : "";
}

export default function CancelEventPage() {
  const eventId = eventIdFrom(useParams());
  const [typed, setTyped] = useState("");
  const [code, setCode] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [summary, setSummary] = useState<{ paidOrders: number; refundPesewas: number; title: string } | null>(null);
  const [notice, setNotice] = useState("");
  const [decision, setDecision] = useState<CancelDecision | null>(null);
  const ready = typed === "CANCEL";

  useEffect(() => {
    if (!eventId) return;
    let current = true;
    void loadCancelSummary(eventId).then((loaded) => {
      if (!current) return;
      if (loaded.blocked) setBlocked(true);
      if (loaded.ok) {
        setSummary({ paidOrders: loaded.paidOrders, refundPesewas: loaded.refundPesewas, title: loaded.title });
      }
    });
    return () => {
      current = false;
    };
  }, [eventId]);

  const summaryLine = summary
    ? `${summary.paidOrders} paid orders. Ticket price to refund: ${formatCedis(summary.refundPesewas)}.`
    : "The ticket price of paid orders is what gets refunded.";

  return (
    <main className="screen">
      <h1>Cancel this event</h1>
      {summary?.title ? <p>{summary.title}</p> : null}
      {blocked ? <p>Contact support</p> : <p>{summaryLine}</p>}
      <p>
        This event was cancelled. Your ticket price is going back to the Mobile Money wallet you paid with, within 14 working days. Fees are non-refundable.
      </p>
      <form
        className="form-stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (!eventId || !ready || blocked) return;
          void cancelOwnedEvent({ eventId, confirm: typed, code }).then((result) => {
            if (result.error === "ended" || result.error === "already_paid_out") {
              setBlocked(true);
              setDecision(null);
              return;
            }
            setDecision(result);
          });
        }}
      >
        <label>
          Email code
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            aria-label="Email code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            style={{ minHeight: 44, width: "100%" }}
          />
        </label>
        <p>
          <button
            className="btn btn-quiet"
            type="button"
            style={{ minHeight: 44 }}
            onClick={() => {
              if (!eventId) return;
              setNotice("");
              void requestCancelCode(eventId).then((result) => {
                setNotice(result.ok ? "We sent a 6-digit code to your email. It lasts 10 minutes." : "That code could not be sent yet.");
              });
            }}
          >
            Email me a code
          </button>
        </p>
        <label>
          Type CANCEL to confirm
          <input
            aria-label="Type CANCEL to confirm"
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            style={{ minHeight: 44, width: "100%" }}
          />
        </label>
        <p>
          <button className="btn btn-primary" type="submit" disabled={!ready || blocked} style={{ minHeight: 44, minWidth: 44 }}>
            Cancel event
          </button>
        </p>
        <p aria-live="polite">{notice}</p>
        {decision?.ok ? (
          <p aria-live="polite">
            Cancelled. {decision.ordersRefunded ?? 0} paid orders. Ticket price refunded:{" "}
            {formatCedis(decision.refundPesewas ?? 0)}.
          </p>
        ) : null}
        {decision && !decision.ok ? <p aria-live="polite">{decision.error === "confirm_required" ? "Type CANCEL to confirm." : "The cancel was not completed."}</p> : null}
        <p>
          <Link href="/organizer">Keep event</Link>
        </p>
      </form>
    </main>
  );
}
