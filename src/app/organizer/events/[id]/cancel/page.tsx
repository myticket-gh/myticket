"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import { CancelEventScreen } from "@/components/organizer/hub/Screens";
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

  const orders = summary?.paidOrders ?? 0;
  const refund = summary?.refundPesewas ?? 0;
  const title = summary?.title || "this event";
  const manageHref = eventId ? `/organizer/events/${eventId}` : "/organizer";

  const liveAction = (
    <button className="hb-danger" type="submit" form="hb-cancel" disabled={!ready || blocked}>
      Cancel event and refund {orders} buyers
    </button>
  );

  return (
    <CancelEventScreen
      organiserName="Organiser"
      title={title}
      closeHref={manageHref}
      keepHref={manageHref}
      orders={orders}
      refundPesewas={refund}
      bookingPesewas={0}
      paymentPesewas={0}
      heldPesewas={refund}
      paidOutPesewas={0}
      liveAction={
        <>
          {liveAction}
          <a className="hb-soft" href={manageHref}>
            Keep event
          </a>
        </>
      }
      confirmSlot={
        <form
          id="hb-cancel"
          className="hb-live-extra"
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
          {blocked ? <p>Contact support</p> : null}
          <label className="hb-label" htmlFor="cancel-code">
            Email code
          </label>
          <input
            className="hb-field"
            id="cancel-code"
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
          <label className="hb-label" htmlFor="cancel-word">
            Type CANCEL to confirm
          </label>
          <input
            className="hb-field"
            id="cancel-word"
            aria-label="Type CANCEL to confirm"
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <p aria-live="polite">{notice}</p>
          {decision?.ok ? (
            <p aria-live="polite">
              Cancelled. {decision.ordersRefunded ?? 0} paid orders. Ticket price refunded: {formatCedis(decision.refundPesewas ?? 0)}.
            </p>
          ) : null}
          {decision && !decision.ok ? <p aria-live="polite">{decision.error === "confirm_required" ? "Type CANCEL to confirm." : "The cancel was not completed."}</p> : null}
        </form>
      }
    />
  );
}
