"use client";

import Link from "next/link";
import { useState } from "react";

import { EVENT_CANCELLED_BUYER_MESSAGE } from "@/lib/payments/refund-copy";

export function CancelEventScreen() {
  const [typed, setTyped] = useState("");
  const ready = typed === "CANCEL";
  return (
    <main className="screen">
      <h1>Cancel this event</h1>
      <p>2 paid orders. Ticket price to refund: GH¢ 50.00. From held money, you owe nothing.</p>
      <p>Fees are non-refundable. {EVENT_CANCELLED_BUYER_MESSAGE}</p>
      <p>The ticket price goes back within 14 working days.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
        }}
      >
        <label>
          Type CANCEL to confirm
          <input
            aria-label="Type CANCEL to confirm"
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        </label>
        <p>
          <button className="btn btn-primary" type="submit" disabled={!ready} style={{ minHeight: 44, minWidth: 44 }}>
            Cancel event
          </button>
        </p>
        <p>
          <Link href="/organizer">Keep event</Link>
        </p>
      </form>
    </main>
  );
}

export default function CancelEventPage() {
  return <CancelEventScreen />;
}
