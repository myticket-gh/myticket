"use client";

import { useState, type FormEvent } from "react";

import { saveDisplayName } from "@/lib/account/actions";
import { cleanDisplayName } from "@/lib/account/model";

import { AccountBar } from "./AccountShell";
import { HelpIcon } from "./icons";

export function NameScreen({ name, back, preview }: { name: string; back: string; preview: boolean }) {
  const [value, setValue] = useState(name);
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = cleanDisplayName(value);
    if (!clean) {
      setError("Use 2 to 80 characters.");
      return;
    }
    if (preview) return;
    const saved = await saveDisplayName(clean);
    if (!saved.ok) {
      setError(saved.error === "name" ? "Use 2 to 80 characters." : "We couldn't save that.");
      return;
    }
    window.location.assign(back);
  }

  return (
    <>
      <AccountBar title="Account" back={back} />
      <form id="ac-name-form" className="ac-wrap ac-split" onSubmit={(event) => void onSubmit(event)}>
        <div>
          <h2 className="ac-title">Your name</h2>
          <p className="ac-lead">Shown on your tickets and to organisers.</p>
          <label htmlFor="ac-full-name">Full name</label>
          <input
            id="ac-full-name"
            name="name"
            value={value}
            autoComplete="name"
            onChange={(event) => {
              setValue(event.target.value);
              setError("");
            }}
          />
          {error ? <p className="ac-error">{error}</p> : null}
        </div>
        <div className="ac-side">
          <button type="submit" className="ac-btn">
            Save
          </button>
        </div>
      </form>
      <p className="ac-help">
        <HelpIcon />
        Need help? <a href="/help">Help centre</a>
      </p>
      <div className="ac-dock">
        <button type="submit" form="ac-name-form" className="ac-btn">
          Save
        </button>
      </div>
    </>
  );
}
