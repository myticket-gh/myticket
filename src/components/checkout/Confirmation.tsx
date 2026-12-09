"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/Button";
import { TicketPass } from "@/components/ticket/TicketPass";
import { DUPLICATE_REFUND, LATE_REFUND, PAY_COPY } from "@/lib/checkout/copy";
import { cardReturnPhase } from "@/lib/checkout/pay-ui";
import { formatCedis } from "@/lib/fees/quote";
import { readTicketPayment, rememberTicketPayment } from "@/lib/tickets/stored-payment";

type Status = {
  found: boolean;
  offline?: boolean;
  paymentStatus?: string;
  result?: string;
  outcome?: string | null;
  orderStatus?: string;
  title?: string;
  buyerName?: string;
  buyerTotalPesewas?: number;
  slug?: string;
};

function storedPass(reference: string): { title?: string; buyerName?: string } | null {
  try {
    const raw = localStorage.getItem(`myticket-pass:${reference}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { title?: string; tickets?: Array<{ holderName?: string }> };
    if (!parsed.tickets?.length) return null;
    return { title: parsed.title, buyerName: parsed.tickets[0]?.holderName };
  } catch {
    return null;
  }
}

export function Confirmation({ reference }: { reference: string }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [pendingSince, setPendingSince] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let stop = false;
    let pending = true;
    function showCachedPass(): boolean {
      const cached = storedPass(reference);
      if (!cached) return false;
      const payment = readTicketPayment(reference);
      setStatus({
        found: true,
        paymentStatus: payment?.paymentStatus ?? "verified",
        outcome: payment?.outcome ?? undefined,
        result: payment?.result ?? undefined,
        buyerTotalPesewas: payment?.buyerTotalPesewas ?? undefined,
        title: payment?.title ?? cached.title,
        buyerName: payment?.buyerName ?? cached.buyerName,
        slug: payment?.slug,
      });
      pending = false;
      return true;
    }
    async function load() {
      try {
        const response = await fetch(`/api/checkout/status?reference=${encodeURIComponent(reference)}`);
        if (stop) return;
        if (!response.ok) {
          if (showCachedPass()) return;
          setStatus({ found: false });
          pending = false;
          return;
        }
        const body = (await response.json()) as Status;
        const waiting = body.paymentStatus === "pending" || body.orderStatus === "pending_payment";
        if (body.found && !waiting) {
          rememberTicketPayment(reference, {
            outcome: body.outcome ?? null,
            result: body.result ?? null,
            buyerTotalPesewas: typeof body.buyerTotalPesewas === "number" ? body.buyerTotalPesewas : null,
            paymentStatus: body.paymentStatus,
            title: body.title,
            buyerName: body.buyerName,
            slug: body.slug,
          });
        }
        setStatus(body);
        pending = waiting;
        if (waiting) setPendingSince((current) => current ?? Date.now());
        else setPendingSince(null);
      } catch {
        if (stop) return;
        if (showCachedPass()) return;
        setStatus({ found: false, offline: true });
        pending = false;
      }
    }
    void load();
    const id = window.setInterval(() => {
      if (pending) void load();
    }, 4000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, [reference, reloadKey]);

  const pending = status ? status.paymentStatus === "pending" || status.orderStatus === "pending_payment" : false;

  useEffect(() => {
    if (!pending || pendingSince == null) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [pending, pendingSince]);

  if (!status) {
    return (
      <main className="hm-root screen ck-status">
        <h1>{PAY_COPY.checking}</h1>
        <p>{PAY_COPY.checkingSoon}</p>
      </main>
    );
  }

  if (!status.found) {
    return (
      <main className="hm-root screen ck-status">
        <h1>{status.offline ? PAY_COPY.offlineConfirm : PAY_COPY.missingConfirm}</h1>
        <p>{status.offline ? PAY_COPY.offlineBody : PAY_COPY.missingBody}</p>
      </main>
    );
  }

  const late = status.result === "late_refund" || status.outcome === "late_refund";
  const duplicate = status.result === "duplicate_refund";
  const free = status.outcome === "free" || status.result === "free";

  return (
    <main className={pending ? "hm-root screen ck-status" : "screen"}>
      {pending ? (
        cardReturnPhase(pendingSince == null ? 0 : now - pendingSince, true) === "still" ? (
          <>
            <h1>{PAY_COPY.stillCard}</h1>
            <Button type="button" onClick={() => setReloadKey((value) => value + 1)}>
              {PAY_COPY.checkAgain}
            </Button>
            {status.slug ? (
              <p>
                <a className="sc-text" href={`/e/${status.slug}`}>
                  {PAY_COPY.backEvent}
                </a>
              </p>
            ) : null}
          </>
        ) : (
          <>
            <h1>{PAY_COPY.checking}</h1>
            <p>{PAY_COPY.checkingSoon}</p>
          </>
        )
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
