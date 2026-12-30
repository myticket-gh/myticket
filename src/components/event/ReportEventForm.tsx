"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { bindTurnstile } from "@/lib/turnstile/widget";

import { FlagIcon } from "./icons";

const TYPES = [
  { value: "scam", label: "Scam" },
  { value: "pay_outside", label: "Pay outside the app" },
  { value: "didnt_happen", label: "Didn't happen" },
] as const;

export function ReportEventForm({
  eventId,
  eventTitle,
  siteKey,
  initialState,
  startOpen = false,
  allowBlock = false,
  initialBlocked = false,
}: {
  eventId: string;
  eventTitle: string;
  siteKey?: string;
  initialState?: "form" | "sent";
  startOpen?: boolean;
  allowBlock?: boolean;
  initialBlocked?: boolean;
}) {
  const [state, setState] = useState<"form" | "sent" | "error">(initialState ?? "form");
  const [open, setOpen] = useState(startOpen && initialState !== "sent");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [blocked, setBlocked] = useState(initialBlocked);
  const [widgetNonce, setWidgetNonce] = useState(0);
  const openerRef = useRef<HTMLButtonElement>(null);

  if (state === "sent") {
    return (
      <section className="ev-stack" aria-label="Report this event">
        <h2 className="ev-label">Report this event</h2>
        <p className="ev-copy" role="status">
          Report sent. Thank you. We have this report for {eventTitle}.
        </p>
        {allowBlock ? (
          blocked ? (
            <p className="ev-copy" role="status">
              You won&apos;t see events from this host on this device.
            </p>
          ) : (
            <Button
              variant="secondary"
              onClick={() => {
                sessionStorage.setItem(`myticket-block:${eventId}`, "1");
                setBlocked(true);
              }}
            >
              Block this organiser
            </Button>
          )
        ) : null}
      </section>
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/report", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          eventId,
          type: String(form.get("type") ?? ""),
          details: String(form.get("details") ?? ""),
          contact: String(form.get("contact") ?? ""),
          turnstileToken: tokenFrom(event.currentTarget, siteKey),
        }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        setState("error");
        setMessage(body.message ?? "That report didn't send. Try again.");
        setWidgetNonce((nonce) => nonce + 1);
        return;
      }
      setOpen(false);
      setState("sent");
    } catch {
      setState("error");
      setMessage("That report didn't send. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="ev-stack ev-report">
      <Button ref={openerRef} variant="quiet" onClick={() => setOpen(true)}>
        <FlagIcon />
        Report this event
      </Button>
      <BottomSheet open={open} onClose={() => setOpen(false)} title="Report this event" openerRef={openerRef}>
        <form className="ev-stack" aria-label="Report this event" onSubmit={onSubmit}>
          <p className="ev-copy">Tell us what is wrong with {eventTitle}. You do not need an account.</p>
          <fieldset className="ev-stack ev-report-options" aria-describedby="report-error">
            <legend className="ev-label">What is wrong?</legend>
            {TYPES.map((type) => (
              <label className="sc-choice" key={type.value}>
                <input type="radio" name="type" value={type.value} defaultChecked={type.value === "scam"} required />
                <span>{type.label}</span>
              </label>
            ))}
          </fieldset>
          <div className="sc-field">
            <label className="sc-field-label" htmlFor="report-details">
              Details
            </label>
            <textarea id="report-details" name="details" required minLength={1} rows={4} aria-describedby="report-error" />
          </div>
          <div className="sc-field">
            <label className="sc-field-label" htmlFor="report-contact">
              How can we reach you? (optional)
            </label>
            <input id="report-contact" name="contact" type="text" autoComplete="off" aria-describedby="report-error" />
          </div>
          <ReportTurnstile siteKey={siteKey} resetKey={widgetNonce} />
          <p id="report-error" className="ev-copy" role="alert" hidden={state !== "error"}>
            {state === "error" ? message : ""}
          </p>
          <Button variant="primary" type="submit" busy={pending}>
            {pending ? "Sending" : "Send report"}
          </Button>
        </form>
      </BottomSheet>
    </section>
  );
}

function tokenFrom(form: HTMLFormElement, siteKey: string | undefined): string {
  return (
    form.querySelector<HTMLTextAreaElement>("[name='cf-turnstile-response']")?.value ||
    (siteKey ? "" : "local-turnstile-ok")
  );
}

function ReportTurnstile({ siteKey, resetKey }: { siteKey: string | undefined; resetKey: number }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!siteKey || !host.current) return;
    let cancel = false;
    let bound: { remove: () => void } | null = null;
    const mount = () => {
      const api = window.turnstile;
      if (cancel || bound || !api || !host.current) return;
      bound = bindTurnstile(host.current, siteKey, api);
    };
    const script = ensureTurnstileScript(mount);
    if (window.turnstile) mount();
    return () => {
      cancel = true;
      script?.removeEventListener("load", mount);
      bound?.remove();
    };
  }, [siteKey, resetKey]);
  if (!siteKey) return null;
  return <div ref={host} className="cf-turnstile" style={{ marginTop: 12, minHeight: 44 }} />;
}

function ensureTurnstileScript(onReady: () => void): HTMLScriptElement | null {
  const existing = document.querySelector<HTMLScriptElement>("script[data-turnstile]");
  if (existing) {
    if (!window.turnstile) existing.addEventListener("load", onReady);
    return existing;
  }
  const script = document.createElement("script");
  script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  script.async = true;
  script.dataset.turnstile = "true";
  script.addEventListener("load", onReady);
  document.head.appendChild(script);
  return script;
}

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: unknown,
        options: { sitekey: string; "expired-callback"?: () => void; "error-callback"?: () => void },
      ) => string;
      reset: (id: string) => void;
      remove: (id: string) => void;
    };
  }
}
