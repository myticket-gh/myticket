"use client";

import { useState } from "react";

import { NetworkLogo } from "@/components/organizer/money/NetworkLogo";

export function CopyButton({
  value,
  label = "Copy",
  className = "mp-chip",
  icon = false,
}: {
  value: string;
  label?: string;
  className?: string;
  icon?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className={className}
      type="button"
      aria-live="polite"
      onClick={() => {
        void navigator.clipboard.writeText(value).then(
          () => setCopied(true),
          () => setCopied(false),
        );
      }}
    >
      {icon ? <CopyIcon /> : null}
      {copied ? "Copied" : label}
    </button>
  );
}

function CopyIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="8" y="8" width="11" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M5 15V5h10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

const NETWORKS = [
  { id: "mtn", label: "MTN MoMo" },
  { id: "telecel", label: "Telecel Cash" },
  { id: "at", label: "AT Money" },
] as const;

export function NetworkPicker({ initial = "mtn" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <div className="mp-nets" role="radiogroup" aria-label="Network">
      {NETWORKS.map((network) => (
        <button
          key={network.id}
          className={value === network.id ? "mp-net is-on" : "mp-net"}
          type="button"
          role="radio"
          aria-checked={value === network.id}
          onClick={() => setValue(network.id)}
        >
          <NetworkLogo network={network.id} compact />
          {network.label}
        </button>
      ))}
    </div>
  );
}

/** Display-only. Does not post a payout change or a freeze. */
export function DisplayAction({
  label,
  note,
  tone = "primary",
}: {
  label: string;
  note: string;
  tone?: "primary" | "danger";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={tone === "danger" ? "mp-danger" : "mp-btn"} type="button" onClick={() => setOpen(true)}>
        {label}
      </button>
      {open ? (
        <p className="mp-status" role="status">
          {note}
        </p>
      ) : null}
    </>
  );
}
