"use client";

import { useState } from "react";

export function LimitChips({
  offer5,
  offer10,
  defaultChoice,
}: {
  offer5: boolean;
  offer10: boolean;
  defaultChoice: "500000" | "1000000" | "other";
}) {
  const [choice, setChoice] = useState(defaultChoice);
  return (
    <>
      <fieldset className="om-chips">
        <legend>Limit you need for this event</legend>
        {offer5 ? (
          <label className={choice === "500000" ? "om-chip is-on" : "om-chip"}>
            <input
              type="radio"
              name="asked_pesewas"
              value="500000"
              checked={choice === "500000"}
              onChange={() => setChoice("500000")}
            />
            GH¢ 5,000.00
          </label>
        ) : null}
        {offer10 ? (
          <label className={choice === "1000000" ? "om-chip is-on" : "om-chip"}>
            <input
              type="radio"
              name="asked_pesewas"
              value="1000000"
              checked={choice === "1000000"}
              onChange={() => setChoice("1000000")}
            />
            GH¢ 10,000.00
          </label>
        ) : null}
        <label className={choice === "other" ? "om-chip is-on" : "om-chip"}>
          <input
            type="radio"
            name="asked_pesewas"
            value="other"
            checked={choice === "other"}
            onChange={() => setChoice("other")}
          />
          Other
        </label>
      </fieldset>
      {choice === "other" ? (
        <label className="om-label">
          Other amount, in cedis
          <input className="mp-field" name="asked_cedis" inputMode="decimal" autoComplete="off" />
        </label>
      ) : null}
    </>
  );
}
