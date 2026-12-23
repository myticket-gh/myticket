"use client";

import { useEffect, useState } from "react";

import { base64UrlToBytes, bytesToBase64Url, FIXED_WINDOW, secondsLeft, timeWindow } from "@/lib/tickets/codec";
import { EXAMPLE_PASS_HOLDERS, EXAMPLE_PASS_TITLE } from "@/lib/tickets/examples";
import { newTicketKey, signWindow } from "@/lib/tickets/keys";
import type { PassPayload } from "@/lib/tickets/pass";
import { passStorageKey, readPassCache, writePassCache, type CachedPass } from "@/lib/tickets/pass-cache";
import { eventHasEnded, ghanaWhen, ghanaWhenShort, liveWallet, multiDayLabel, multiDaySpan, walletPlatform, type WalletPlatform } from "@/lib/tickets/pass-ui";
import { qrSvg } from "@/lib/tickets/qr";

import { PassFrame, PassScreen } from "./PassScreen";
import { TicketStateView } from "./TicketStateView";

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
  const [pass, setPass] = useState<CachedPass | null>(null);
  const [online, setOnline] = useState(true);
  const [platform, setPlatform] = useState<WalletPlatform>("desktop");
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
      const key = passStorageKey(reference, token);
      const cached = readPassCache(key);
      try {
        const claim = reference ? { reference } : { token: token ?? "" };
        const response = await fetch("/api/tickets/pass", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(claim),
        });
        if (!response.ok) {
          if (cached && !stop) setPass(cached);
          else if (!stop) setProblem(response.status === 404 ? "missing" : "error");
          return;
        }
        const body = (await response.json()) as PassPayload;
        const offsetMs = body.serverNow - Date.now();
        const next = { ...body, offsetMs };
        writePassCache(key, next);
        if (!stop) setPass(next);
        await cacheShell(body).catch(() => undefined);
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
      if (!ticket || !ticket.privateKey) return;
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

  useEffect(() => {
    setOnline(navigator.onLine);
    setPlatform(walletPlatform(navigator.userAgent, window.matchMedia("(min-width: 1024px)").matches));
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const ticket = pass?.tickets[selected] ?? pass?.tickets[0];
  const span = pass ? multiDaySpan(pass.startsAt, pass.endsAt) : null;
  const wallet = ticket ? liveWallet(platform, ticket.googleWalletUrl, span != null) : null;
  const ended = pass ? eventHasEnded(pass.endsAt) : false;

  if (problem === "missing" || problem === "error" || (pass && ended)) {
    const state = problem === "missing" ? (
      <TicketStateView
        screen="pass-missing"
        cards={[{ title: "Ticket", meta: "Check the link from your email or WhatsApp" }]}
        badge="Not found"
        headline="We could not find that ticket"
        body="Check the link from your email or WhatsApp."
        primary={{ label: "Find my tickets", href: "/find" }}
      />
    ) : problem === "error" && !online ? (
      <TicketStateView
        screen="tk6"
        cards={[{ title: "Ticket", meta: "Not saved on this phone yet" }]}
        badge="Needs signal once"
        tone="gold"
        headline="Open this ticket once with signal"
        body="This ticket hasn't been saved to this phone yet. Connect to data or Wi-Fi for a few seconds and it will work offline after that."
        primary={{ label: "Try again", onClick: () => window.location.reload() }}
      />
    ) : problem === "error" ? (
      <TicketStateView
        screen="pass-error"
        cards={[{ title: "Ticket", meta: "Try again in a moment" }]}
        badge="Couldn't open"
        headline="We could not open the ticket"
        body="Check the link and try again in a moment."
        primary={{ label: "Try again", onClick: () => window.location.reload() }}
      />
    ) : pass ? (
      <TicketStateView
        screen="tk4"
        cards={[{ title: pass.title, meta: [pass.tierName, ghanaWhenShort(pass.startsAt)].filter(Boolean).join(" · "), dimmed: true }]}
        badge="Ended"
        headline="Hope you enjoyed it"
        body={`${pass.title} has ended.`}
        primary={pass.slug ? { label: "Rate this event", href: `/e/${pass.slug}` } : undefined}
        secondary={{ label: "Find events", href: "/search" }}
      />
    ) : null;
    if (!framed) return state;
    return <PassFrame screen={problem === "missing" ? "pass-missing" : problem === "error" ? "pass-error" : "tk4"}>{state}</PassFrame>;
  }

  const body = (
    <>
      {!pass && !problem ? framed ? <h1>Opening your ticket</h1> : <p>Opening your ticket.</p> : null}
      {pass && ticket ? (
        <>
          <PassScreen
            heading={heading}
            title={pass.title}
            tickets={pass.tickets}
            selected={selected}
            onSelect={setSelected}
            svg={svg}
            seconds={seconds}
            backupCode={backup}
            onShowBackup={() => setBackup(ticket.backupCode)}
            googleWalletUrl={wallet ? ticket.googleWalletUrl : null}
            walletLabel={wallet?.label ?? null}
            venue={pass.venue}
            whenLabel={ghanaWhen(pass.startsAt)}
            tierName={pass.tierName}
            dayLabel={span ? multiDayLabel(pass.startsAt, span) : ""}
            footerNote={span ? "Passes for more than one day have no Wallet backup. Show this live ticket each day." : ""}
            offlineReady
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
    EXAMPLE_PASS_HOLDERS.map(async (holderName, seq) => {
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
    title: EXAMPLE_PASS_TITLE,
    venue: "Yard, Accra",
    startsAt: null,
    endsAt: null,
    fixedQr: false,
    slug: "example-long-name",
    tierName: "General",
    tickets,
  };
}

async function cacheShell(pass?: PassPayload) {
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
  if (pass) {
    await cache.put(
      "/api/tickets/pass",
      new Response(JSON.stringify(pass), { headers: { "Content-Type": "application/json" } }),
    );
  }
  document.documentElement.dataset.passCached = "true";
}
