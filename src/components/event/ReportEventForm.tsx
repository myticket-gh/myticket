"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { bindTurnstile } from "@/lib/turnstile/widget";

const TYPES = [
  { value: "scam", label: "Scam" },
  { value: "pay_outside", label: "Pay outside the app" },
  { value: "didnt_happen", label: "Didn't happen" },
] as const;

const fieldStyle = {
  display: "flex",
  flexDirection: "column" as const,
  gap: 8,
  marginTop: 12,
};

const controlStyle = {
  minHeight: 44,
  width: "100%",
  background: "var(--surface)",
  color: "var(--ink)",
  border: "1px solid var(--field-border)",
  borderRadius: 8,
  padding: "10px 12px",
};

export function ReportEventForm({
  eventId,
  eventTitle,
  siteKey,
  initialState,
}: {
  eventId: string;
  eventTitle: string;
  siteKey?: string;
  initialState?: "form" | "sent";
}) {
  const [state, setState] = useState<"form" | "sent" | "error">(initialState ?? "form");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [widgetNonce, setWidgetNonce] = useState(0);

  if (state === "sent") {
    return (
      <section aria-label="Report this event" style={{ background: "var(--surface)", color: "var(--ink)", marginTop: 24 }}>
        <h2 style={{ fontSize: 20 }}>Report this event</h2>
        <p role="status">Report sent. Thank you. We have this report for {eventTitle}.</p>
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
      setState("sent");
    } catch {
      setState("error");
      setMessage("That report didn't send. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section style={{ background: "var(--surface)", color: "var(--ink)", marginTop: 24 }}>
      <h2 style={{ fontSize: 20 }}>Report this event</h2>
      <p>Tell us what is wrong with {eventTitle}. You do not need an account.</p>
      <form aria-label="Report this event" onSubmit={onSubmit}>
        <div style={fieldStyle}>
          <label htmlFor="report-type" style={{ minHeight: 44, display: "flex", alignItems: "center" }}>
            What is wrong?
          </label>
          <select id="report-type" name="type" required defaultValue="scam" aria-describedby="report-error" style={controlStyle}>
            {TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>
        <div style={fieldStyle}>
          <label htmlFor="report-details" style={{ minHeight: 44, display: "flex", alignItems: "center" }}>
            Details
          </label>
          <textarea id="report-details" name="details" required minLength={1} rows={4} aria-describedby="report-error" style={controlStyle} />
        </div>
        <div style={fieldStyle}>
          <label htmlFor="report-contact" style={{ minHeight: 44, display: "flex", alignItems: "center" }}>
            How can we reach you? (optional)
          </label>
          <input id="report-contact" name="contact" type="text" autoComplete="off" aria-describedby="report-error" style={controlStyle} />
        </div>
        <ReportTurnstile siteKey={siteKey} resetKey={widgetNonce} />
        <p id="report-error" role="alert" hidden={state !== "error"} style={{ color: "var(--danger)" }}>
          {state === "error" ? message : ""}
        </p>
        <button type="submit" disabled={pending} style={{ ...controlStyle, marginTop: 16, fontWeight: 700, background: "var(--btn-bg)", color: "var(--btn-fg)", border: 0 }}>
          {pending ? "Sending" : "Send report"}
        </button>
      </form>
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
