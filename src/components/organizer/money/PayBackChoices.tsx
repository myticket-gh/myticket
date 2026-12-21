"use client";

import { useState } from "react";

export function PayBackChoices() {
  const [method, setMethod] = useState<"momo" | "link">("momo");
  return (
    <fieldset className="mn-choices">
      <legend className="mn-sr">How to pay</legend>
      <label className={method === "momo" ? "mn-choice is-on" : "mn-choice"}>
        <input
          type="radio"
          name="payback"
          value="momo"
          checked={method === "momo"}
          onChange={() => setMethod("momo")}
        />
        <span>
          <strong>MoMo prompt</strong>
          <span>MTN MoMo 024 555 0142 · approve on your phone</span>
        </span>
      </label>
      <label className={method === "link" ? "mn-choice is-on" : "mn-choice"}>
        <input
          type="radio"
          name="payback"
          value="link"
          checked={method === "link"}
          onChange={() => setMethod("link")}
        />
        <span>
          <strong>Payment link</strong>
          <span>Pay by card or MoMo from a myticket.gh link we email you</span>
        </span>
      </label>
    </fieldset>
  );
}

export function GatedPayButton({ label }: { label: string }) {
  const [note, setNote] = useState<string | null>(null);
  return (
    <>
      <button
        className="mn-btn"
        type="button"
        onClick={() => setNote("Paying this back is not turned on. Nothing was charged, and no money moves.")}
      >
        {label}
      </button>
      {note ? (
        <p className="mn-live" role="status">
          {note}
        </p>
      ) : null}
    </>
  );
}
