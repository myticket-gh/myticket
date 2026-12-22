"use client";

import { useState } from "react";

import { MoneyGlyph } from "./MoneyFrame";

const NETWORKS = [
  { id: "mtn", label: "MTN", tone: "mtn" },
  { id: "telecel", label: "Telecel", tone: "telecel" },
  { id: "at", label: "AT Money", tone: "at" },
] as const;

export function GetPaidFields({
  accountName,
  defaultNumber,
  ghanaCard,
  preview,
}: {
  accountName: string;
  defaultNumber: string;
  ghanaCard: string;
  preview: boolean;
}) {
  const [method, setMethod] = useState<"momo" | "bank">("momo");
  const [network, setNetwork] = useState<(typeof NETWORKS)[number]["id"]>("mtn");
  const resolved = accountName.trim().toUpperCase();

  return (
    <form
      id="get-paid-form"
      className="om-form"
      action={preview ? undefined : "/api/organizer"}
      method={preview ? undefined : "post"}
      onSubmit={preview ? (event) => event.preventDefault() : undefined}
    >
      {preview ? null : <input type="hidden" name="action" value="recipient" />}
      <input type="hidden" name="accountName" value={accountName} />
      <input type="hidden" name="network" value={network} />
      <div className="om-seg" role="tablist" aria-label="Payout method">
        <button
          className={method === "momo" ? "om-seg-btn is-on" : "om-seg-btn"}
          type="button"
          role="tab"
          aria-selected={method === "momo"}
          onClick={() => setMethod("momo")}
        >
          Mobile Money
        </button>
        <button
          className={method === "bank" ? "om-seg-btn is-on" : "om-seg-btn"}
          type="button"
          role="tab"
          aria-selected={method === "bank"}
          onClick={() => setMethod("bank")}
        >
          Bank account
        </button>
      </div>
      {method === "bank" ? (
        <p className="om-help" role="status">
          Bank accounts are not available yet. Use Mobile Money to get paid.
        </p>
      ) : (
        <>
          <div className="om-nets" role="radiogroup" aria-label="Network">
            {NETWORKS.map((item) => (
              <button
                key={item.id}
                className={network === item.id ? `om-net is-on om-${item.tone}` : `om-net om-${item.tone}`}
                type="button"
                role="radio"
                aria-checked={network === item.id}
                onClick={() => setNetwork(item.id)}
              >
                <span className="om-swatch" />
                {item.label}
              </button>
            ))}
          </div>
          <label className="om-label" htmlFor="momo-number">
            MoMo number
          </label>
          <input
            className="mp-field"
            id="momo-number"
            name="accountNumber"
            defaultValue={defaultNumber}
            inputMode="tel"
            autoComplete="tel"
            required={!preview}
            readOnly={preview}
          />
          {resolved ? (
            <p className="om-ok">
              <MoneyGlyph name="check" size={16} />
              Account name: {resolved}
            </p>
          ) : null}
          <label className="om-label" htmlFor="ghana-card">
            Ghana Card number
          </label>
          <input
            className="mp-field om-card-field"
            id="ghana-card"
            name="ghanaCard"
            defaultValue={ghanaCard}
            autoComplete="off"
            readOnly={preview}
          />
          <p className="om-help">The name on your Ghana Card must match the payout account.</p>
        </>
      )}
      <p className="om-shield">
        <MoneyGlyph name="shield" size={18} />
        <span>
          We pay you through Paystack, our licensed payment partner. We hold your ticket money and pay it out 72 hours
          after your event ends, if there’s no open refund or dispute.
        </span>
      </p>
    </form>
  );
}

export function GetPaidFixFields({
  defaultNumber,
  preview,
  accountName,
}: {
  defaultNumber: string;
  preview: boolean;
  accountName: string;
}) {
  return (
    <form
      id="get-paid-fix-form"
      className="om-form"
      action={preview ? undefined : "/api/organizer"}
      method={preview ? undefined : "post"}
      onSubmit={preview ? (event) => event.preventDefault() : undefined}
    >
      {preview ? null : <input type="hidden" name="action" value="recipient" />}
      <input type="hidden" name="accountName" value={accountName} />
      <input type="hidden" name="network" value="mtn" />
      <label className="om-label" htmlFor="fix-momo">
        Payout MoMo number
      </label>
      <input
        className="mp-field"
        id="fix-momo"
        name="accountNumber"
        defaultValue={defaultNumber}
        inputMode="tel"
        autoComplete="tel"
        required={!preview}
        readOnly={preview}
      />
      <p className="om-help">Use a number in your own name, or update the name with your network.</p>
      <p className="om-upload">Upload Ghana Card again</p>
      <p className="om-help">Free events keep working while we check.</p>
    </form>
  );
}
