"use client";

import { useEffect, useState } from "react";

import { TicketPass } from "@/components/ticket/TicketPass";
import { DUPLICATE_REFUND, LATE_REFUND } from "@/lib/checkout/copy";
import { formatCedis } from "@/lib/fees/quote";

type Status = {
  found: boolean;
  paymentStatus?: string;
  result?: string;
  outcome?: string | null;
  orderStatus?: string;
  title?: string;
  buyerName?: string;
  buyerTotalPesewas?: number;
  slug?: string;
};

export function Confirmation({ reference }: { reference: string }) {
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    let stop = false;
    let pending = true;
    async function load() {
      const response = await fetch(`/api/checkout/status?reference=${encodeURIComponent(reference)}`);
      if (stop) return;
      if (!response.ok) {
        setStatus({ found: false });
        pending = false;
        return;
      }
      const body = (await response.json()) as Status;
      setStatus(body);
      pending = body.paymentStatus === "pending" || body.orderStatus === "pending_payment";
    }
    void load();
    const id = window.setInterval(() => {
      if (pending) void load();
    }, 4000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, [reference]);

  if (!status) {
    return (
      <main className="screen">
        <h1>Checking your payment</h1>
        <p>This usually takes a moment.</p>
      </main>
    );
  }

  if (!status.found) {
    return (
      <main className="screen">
        <h1>We could not find that payment</h1>
        <p>Check the link from your checkout page.</p>
      </main>
    );
  }

  const pending = status.paymentStatus === "pending" || status.orderStatus === "pending_payment";
  const late = status.result === "late_refund" || status.outcome === "late_refund";
  const duplicate = status.result === "duplicate_refund";
  const free = status.outcome === "free" || status.result === "free";

  return (
    <main className="screen">
      {pending ? (
        <>
          <h1>Waiting for payment</h1>
          <p role="status">We are still confirming this payment. This page checks again every few seconds.</p>
          <p>No ticket is issued until the payment is confirmed. Closing the page does not cancel the hold.</p>
        </>
      ) : null}
      {late ? (
        <>
          <h1>Payment refund</h1>
          <p className="note note-warn" role="status">
            {LATE_REFUND}
          </p>
        </>
      ) : null}
      {duplicate ? (
        <>
          <h1>Second charge</h1>
          <p className="note note-warn" role="status">
            {DUPLICATE_REFUND}
          </p>
        </>
      ) : null}
      {!pending && !late && !duplicate ? (
        <>
          <h1>{free ? "You're in" : "You're in"}</h1>
          <p className="note note-ok" role="status">
            {status.buyerName ? `${status.buyerName} is on the list for ` : "You're on the list for "}
            {status.title}.
            {status.outcome === "late_paid" ? " The payment arrived late, and a ticket was still available." : ""}
          </p>
          {typeof status.buyerTotalPesewas === "number" && status.buyerTotalPesewas > 0 ? (
            <p className="price">Paid {formatCedis(status.buyerTotalPesewas)}</p>
          ) : (
            <p>Free ticket</p>
          )}
          <TicketPass reference={reference} heading="h2" framed={false} />
        </>
      ) : null}
      {status.slug ? (
        <p>
          <a href={`/e/${status.slug}`}>Back to the event</a>
        </p>
      ) : null}
    </main>
  );
}
