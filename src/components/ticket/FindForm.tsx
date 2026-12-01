"use client";

import { useState, type FormEvent } from "react";

export function FindForm() {
  const [channel, setChannel] = useState<"whatsapp" | "email">("whatsapp");
  const [contact, setContact] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [links, setLinks] = useState<string[]>([]);
  const [asked, setAsked] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLinks([]);
    const response = await fetch("/api/tickets/find", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contact, channel, ...(asked && code ? { code } : {}) }),
    });
    const body = (await response.json()) as { message?: string; links?: string[] };
    if (Array.isArray(body.links) && body.links.length > 0) {
      setLinks(body.links);
      setMessage("");
      return;
    }
    setMessage(body.message ?? "If we have tickets for that contact, we sent a code.");
    if (response.ok && !asked) setAsked(true);
  }

  return (
    <form onSubmit={(event) => void submit(event)}>
      <fieldset>
        <legend>Where should we send the code?</legend>
        <label>
          <input
            type="radio"
            name="channel"
            value="whatsapp"
            checked={channel === "whatsapp"}
            onChange={() => setChannel("whatsapp")}
          />
          WhatsApp
        </label>
        <label>
          <input type="radio" name="channel" value="email" checked={channel === "email"} onChange={() => setChannel("email")} />
          Email
        </label>
      </fieldset>
      <label>
        {channel === "email" ? "Email" : "WhatsApp number"}
        <input
          name="contact"
          autoComplete={channel === "email" ? "email" : "tel"}
          inputMode={channel === "email" ? "email" : "tel"}
          value={contact}
          onChange={(event) => setContact(event.target.value)}
          required
        />
      </label>
      {asked ? (
        <label>
          Code
          <input name="code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} />
        </label>
      ) : null}
      <button type="submit" className="btn btn-primary">
        {asked ? "Show my tickets" : "Send a code"}
      </button>
      {message ? <p role="status">{message}</p> : null}
      {links.length > 0 ? (
        <ul>
          {links.map((href) => (
            <li key={href}>
              <a href={href}>Open ticket</a>
            </li>
          ))}
        </ul>
      ) : null}
    </form>
  );
}
