"use client";

import { useEffect, useState } from "react";

import { base64UrlToBytes, bytesToBase64Url, FIXED_WINDOW, secondsLeft, timeWindow } from "@/lib/tickets/codec";
import { WORST_TICKET_NAMES } from "@/lib/tickets/examples";
import { newTicketKey, signWindow } from "@/lib/tickets/keys";
import type { PassPayload } from "@/lib/tickets/pass";
import { qrSvg } from "@/lib/tickets/qr";
import { readTicketPayment } from "@/lib/tickets/stored-payment";

import { PassFrame, PassScreen } from "./PassScreen";

type Cached = PassPayload & { offsetMs: number };

const CACHE = "myticket-pass-v1";

export function TicketPass({
  reference,
  token,
  example = false,
  heading = "h2",
  framed = true,
}: {
  reference?: string;
  token?: string;
  example?: boolean;
  heading?: "h1" | "h2";
  framed?: boolean;
}) {
  const [pass, setPass] = useState<Cached | null>(null);
  const [selected, setSelected] = useState(0);
  const [svg, setSvg] = useState("");
  const [seconds, setSeconds] = useState<number | null>(null);
  const [backup, setBackup] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let stop = false;
    async function load() {
      if (example) {
        const made = await examplePass();
        if (!stop) setPass({ ...made, offsetMs: 0 });
        await cacheShell().catch(() => undefined);
        return;
      }
      const key = storageKey(reference, token);
      const cached = readCache(key);
      try {
        const query = reference ? `reference=${encodeURIComponent(reference)}` : `token=${encodeURIComponent(token ?? "")}`;
        const response = await fetch(`/api/tickets/pass?${query}`);
        if (!response.ok) {
          if (cached && !stop) setPass(cached);
          else if (!stop) setProblem(response.status === 404 ? "missing" : "error");
          return;
        }
        const body = (await response.json()) as PassPayload;
        const offsetMs = body.serverNow - Date.now();
        const next = { ...body, offsetMs };
        writeCache(key, next);
        if (!stop) setPass(next);
        await cacheShell(query, body).catch(() => undefined);
      } catch {
        if (cached && !stop) setPass(cached);
        else if (!stop) setProblem("error");
      }
    }
    void load();
    return () => {
      stop = true;
    };
  }, [example, reference, token]);

  useEffect(() => {
    if (!pass) return;
    const ticket = pass.tickets[selected] ?? pass.tickets[0];
    if (!ticket) return;
    const offsetMs = pass.offsetMs;
    let stop = false;
    async function draw() {
      if (!ticket) return;
      const tokenBytes = base64UrlToBytes(ticket.token);
      const secret = base64UrlToBytes(ticket.privateKey);
      const window = ticket.fixedQr ? FIXED_WINDOW : timeWindow(Date.now(), offsetMs);
      const text = signWindow(secret, tokenBytes, window, ticket.revocation);
      const next = await qrSvg(text);
      if (stop) return;
      setSvg(next);
      if (ticket.fixedQr) {
        setSeconds(null);
        return;
      }
      const left = secondsLeft(Date.now(), offsetMs);
      setSeconds(left);
      if (left === 10 || left === 1) setAnnounce(`${left} seconds until a new code`);
    }
    void draw();
    const id = window.setInterval(() => void draw(), 250);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, [pass, selected]);

  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const wake = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } };
    void wake.wakeLock
      ?.request("screen")
      .then((sent) => {
        lock = sent;
      })
      .catch(() => undefined);
    return () => {
      void lock?.release();
    };
  }, []);

  const ticket = pass?.tickets[selected] ?? pass?.tickets[0];

  const body = (
    <>
      {!pass && !problem ? framed ? <h1>Opening your ticket</h1> : <p>Opening your ticket.</p> : null}
      {problem === "missing" ? (
        framed ? (
          <>
            <h1>We could not find that ticket</h1>
            <p>Check the link from your email or WhatsApp.</p>
          </>
        ) : (
          <p>We could not find that ticket. Check the link from your email or WhatsApp.</p>
        )
      ) : null}
      {problem === "error" ? (
        framed ? (
          <>
            <h1>We could not open the ticket</h1>
            <p>Check the link and try again in a moment.</p>
          </>
        ) : (
          <p>We could not open the ticket. Check the link and try again in a moment.</p>
        )
      ) : null}
      {pass && ticket ? (
        <>
          <PassScreen
            heading={heading}
            title={pass.title}
            example={example}
            tickets={pass.tickets}
            selected={selected}
            onSelect={setSelected}
            svg={svg}
            seconds={seconds}
            backupCode={backup}
            onShowBackup={() => setBackup(ticket.backupCode)}
            googleWalletUrl={ticket.googleWalletUrl ?? null}
          />
          <p className="visually-hidden" aria-live="polite">
            {announce}
          </p>
        </>
      ) : null}
    </>
  );

  if (!framed) return body;
  return <PassFrame>{body}</PassFrame>;
}

async function examplePass(): Promise<PassPayload> {
  const tickets = await Promise.all(
    WORST_TICKET_NAMES.map(async (holderName, seq) => {
      const { privateKey, publicKey } = newTicketKey();
      return {
        token: bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16))),
        seq,
        holderName,
        publicKey: bytesToBase64Url(publicKey),
        privateKey: bytesToBase64Url(privateKey),
        revocation: 0,
        backupCode: "HNK4P7WQ",
        fixedQr: false,
        googleWalletUrl: null,
      };
    }),
  );
  return {
    serverNow: Date.now(),
    reference: "example",
    title: "Example: Long Name Night",
    venue: "Example Yard, Accra",
    startsAt: null,
    endsAt: null,
    fixedQr: false,
    slug: "example-long-name",
    tierName: "General",
    tickets,
  };
}

function storageKey(reference?: string, token?: string): string {
  return `myticket-pass:${reference ?? token ?? "example"}`;
}

function readCache(key: string): Cached | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Cached;
    if (!parsed?.tickets?.length || typeof parsed.offsetMs !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(key: string, pass: Cached) {
  const reference = key.startsWith("myticket-pass:") ? key.slice("myticket-pass:".length) : "";
  const payment = reference ? readTicketPayment(reference) : null;
  localStorage.setItem(key, JSON.stringify(payment ? { ...pass, payment } : pass));
}

async function cacheShell(query?: string, pass?: PassPayload) {
  if (!("serviceWorker" in navigator) || !("caches" in window)) return;
  const registration = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  registration.update().catch(() => undefined);
  const cache = await caches.open(CACHE);
  const resources = performance
    .getEntriesByType("resource")
    .map((entry) => entry.name)
    .filter((name) => name.startsWith(location.origin) && (name.includes("/_next/static/") || name.includes("/fonts/")));
  await Promise.all(
    [location.href, ...resources].map(async (url) => {
      try {
        const response = await fetch(url);
        if (response.ok) await cache.put(url, response.clone());
      } catch {
        /* A missed asset is retried on the next online open. */
      }
    }),
  );
  if (query && pass) {
    await cache.put(
      `/api/tickets/pass?${query}`,
      new Response(JSON.stringify(pass), { headers: { "Content-Type": "application/json" } }),
    );
  }
  document.documentElement.dataset.passCached = "true";
}
