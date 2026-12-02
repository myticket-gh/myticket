"use client";

import Link from "next/link";
import { useState } from "react";

export default function ConfirmYouPage() {
  const [code, setCode] = useState("");
  return (
    <main className="screen">
      <h1>Confirm it&apos;s you</h1>
      <p>We sent a 6-digit code to your email. A WhatsApp code is not enough to cancel an event. The code lasts 10 minutes.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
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
          />
        </label>
        <p>
          <button className="btn btn-primary" type="submit" disabled={code.length !== 6} style={{ minHeight: 44 }}>
            Confirm
          </button>
        </p>
        <p>
          <button className="btn btn-quiet" type="button" style={{ minHeight: 44 }}>
            Resend code
          </button>
        </p>
        <p>
          <Link href="/organizer">Back</Link>
        </p>
      </form>
    </main>
  );
}
