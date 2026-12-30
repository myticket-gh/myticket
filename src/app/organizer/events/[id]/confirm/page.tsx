"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

import { requestCancelCode } from "@/lib/organizer/cancel-event";

export default function ConfirmYouPage() {
  const params = useParams();
  const eventId = typeof params.id === "string" ? params.id : "";
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState("");

  async function sendCode() {
    if (!eventId) return;
    const result = await requestCancelCode(eventId);
    setNotice(result.ok ? "We sent a 6-digit code to your email. It lasts 10 minutes." : "That code could not be sent yet.");
  }

  return (
    <main className="screen">
      <h1>Confirm it&apos;s you</h1>
      <p>We sent a 6-digit code to your email. A WhatsApp code is not enough to cancel an event. The code lasts 10 minutes.</p>
      <form
        className="form-stack"
        onSubmit={(event) => {
          event.preventDefault();
          setNotice("Enter this code on the cancel screen. The word CANCEL is checked there.");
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
          <button className="btn btn-primary" type="submit" disabled={code.length !== 6} style={{ minHeight: 44 }}>
            Confirm
          </button>
        </p>
        <p>
          <button className="btn btn-quiet" type="button" style={{ minHeight: 44 }} onClick={() => void sendCode()}>
            Resend code
          </button>
        </p>
        <p aria-live="polite">{notice}</p>
        {eventId ? (
          <p>
            <Link href={`/organizer/events/${eventId}/cancel`}>Continue to cancel</Link>
          </p>
        ) : null}
        <p>
          <Link href="/">Home</Link>
          {" · "}
          <Link href="/organizer">Back</Link>
        </p>
      </form>
    </main>
  );
}
