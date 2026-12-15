"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import { SiteLink } from "@/components/shell/SiteLink";
import { CONTACT_TOPICS } from "@/lib/contact/topics";
import { buyerFaqs, cookies, gateFaqs, organiserFaqs, pricingCopy, privacy, refunds, terms, type LegalSection } from "@/lib/public-info/copy";
import { REPORT_REASONS } from "@/lib/reports/reasons";

import type { PublicInfoId } from "@/lib/public-info/frames";

import { InfoBack, PublicInfoChrome } from "./PublicInfoChrome";

function tokenFrom(form: HTMLFormElement, siteKey: string | undefined): string {
  return form.querySelector<HTMLTextAreaElement>("[name='cf-turnstile-response']")?.value || (siteKey ? "" : "local-turnstile-ok");
}

export function LegalScreen({
  title,
  updated,
  sections,
}: {
  title: string;
  updated: string;
  sections: LegalSection[];
}) {
  return (
    <PublicInfoChrome>
      <div className="pi-legal">
        <nav className="pi-toc" aria-label="On this page">
          <p>On this page</p>
          {sections.map((section, index) => (
            <a key={section.id} href={`#${section.id}`} aria-current={index === 0 ? "true" : undefined}>
              {section.title}
            </a>
          ))}
        </nav>
        <article>
          <InfoBack />
          <div className="pi-body">
          <span className="pi-badge">Draft · needs legal review</span>
          <h1 className="pi-h">{title}</h1>
          <p className="pi-updated">Last updated {updated}</p>
          {sections.map((section) => (
            <section key={section.id} id={section.id}>
              <h2 className="pi-sec">{section.title}</h2>
              <p className="pi-copy">{section.body}</p>
            </section>
          ))}
          </div>
        </article>
        <aside className="pi-card pi-aside">
          <h2>Still stuck?</h2>
          <p className="pi-copy">Chat with us on WhatsApp or send a message. We reply within a day.</p>
          <SiteLink className="pi-btn" href="/contact">
            Contact us
          </SiteLink>
        </aside>
      </div>
    </PublicInfoChrome>
  );
}

export function TermsScreen() {
  return <LegalScreen title="Terms" updated="29 Nov 2026" sections={terms} />;
}

export function PrivacyScreen() {
  return <LegalScreen title="Privacy" updated="1 Dec 2026" sections={privacy} />;
}

export function RefundsScreen() {
  return <LegalScreen title="Refund policy" updated="1 Dec 2026" sections={refunds} />;
}

export function CookiesScreen() {
  return <LegalScreen title="Cookies" updated="29 Nov 2026" sections={cookies} />;
}

const hubs = [
  { href: "/find", title: "Tickets and Find my tickets", line: "Lost email, transfers, Wallet" },
  { href: "/refunds", title: "Payments and refunds", line: "MoMo, cards, fees, date changes" },
  { href: "/pricing", title: "Selling tickets", line: "Get paid, limits, payouts" },
  { href: "/gate-scanner", title: "Gate scanner", line: "Staff links, offline, backup codes" },
];

export function HelpScreen() {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = hubs.filter((hub) => !needle || `${hub.title} ${hub.line}`.toLowerCase().includes(needle));
  return (
    <PublicInfoChrome back barTitle="Help" className="pi-help">
      <div className="pi-split">
      <div className="pi-body">
        <form role="search" onSubmit={(event) => event.preventDefault()}>
          <label className="pi-search">
            <span className="hm-sr">Search help</span>
            <SearchIcon />
            <input value={query} placeholder="Search help" onChange={(event) => setQuery(event.target.value)} />
          </label>
        </form>
        <div className="pi-hubs">
          {shown.map((hub) => (
            <SiteLink className="pi-hub" key={hub.href} href={hub.href}>
              <span className="pi-ico" aria-hidden="true">
                <HubIcon name={hub.href} />
              </span>
              <span>
                <b>{hub.title}</b>
                <small>{hub.line}</small>
              </span>
              <Chevron />
            </SiteLink>
          ))}
        </div>
        <section className="pi-card pi-stuck">
          <h2>Still stuck?</h2>
          <p className="pi-copy">We reply on WhatsApp 8 AM to 10 PM, every day.</p>
          <a className="pi-btn sm" href="https://wa.me/233300000000">
            <ChatIcon /> Chat on WhatsApp
          </a>
          <a className="pi-btn quiet sm" href="mailto:help@myticket.gh">
            <MailIcon /> Email help@myticket.gh
          </a>
          <span className="pi-badge">PLACEHOLDER · real number and email to come</span>
        </section>
      </div>
      <aside className="pi-card pi-aside">
        <h2>Still stuck?</h2>
        <p className="pi-copy">Chat with us on WhatsApp or send a message. We reply within a day.</p>
        <SiteLink className="pi-btn" href="/contact">
          Contact us
        </SiteLink>
      </aside>
      </div>
    </PublicInfoChrome>
  );
}

const faqGroups = {
  Buyers: buyerFaqs,
  Organisers: organiserFaqs,
  Gate: gateFaqs,
} as const;

export function FaqScreen() {
  const [group, setGroup] = useState<keyof typeof faqGroups>("Buyers");
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(buyerFaqs.filter((item) => item.open).map((item) => [item.q, true])),
  );
  return (
    <PublicInfoChrome>
      <div className="pi-split">
      <div className="pi-body">
        <h1 className="pi-h">FAQs</h1>
        <div className="pi-chips" role="group" aria-label="FAQ topics">
          {(Object.keys(faqGroups) as (keyof typeof faqGroups)[]).map((name) => (
            <button key={name} type="button" className="pi-chip" aria-pressed={group === name} onClick={() => setGroup(name)}>
              {name}
            </button>
          ))}
        </div>
        <div>
          {faqGroups[group].map((item) => {
            const shown = Boolean(open[item.q]);
            return (
              <div className="pi-faq" key={item.q}>
                <button type="button" aria-expanded={shown} onClick={() => setOpen((current) => ({ ...current, [item.q]: !shown }))}>
                  <span>{item.q}</span>
                  <span aria-hidden="true">{shown ? "–" : "+"}</span>
                </button>
                {shown ? <p>{item.a}</p> : null}
              </div>
            );
          })}
        </div>
      </div>
      <aside className="pi-card pi-aside">
        <h2>Still stuck?</h2>
        <p className="pi-copy">Chat with us on WhatsApp or send a message. We reply within a day.</p>
        <SiteLink className="pi-btn" href="/contact">
          Contact us
        </SiteLink>
      </aside>
      </div>
    </PublicInfoChrome>
  );
}

export function PricingScreen() {
  return (
    <PublicInfoChrome>
      <div className="pi-split pi-pricing">
      <div className="pi-body">
        <h1 className="pi-h">Simple pricing</h1>
        <p className="pi-lead">Organisers keep their full ticket price.</p>
        <section className="pi-card">
          <h2>Paid events</h2>
          <p className="pi-copy">
            Buyers pay <b>6% + {pricingCopy.fee}</b> per ticket, plus the 1.95% payment fee. Email and WhatsApp delivery included.
          </p>
          <div className="pi-flat">
            <div className="pi-row">
              <span>Ticket price</span>
              <span>{pricingCopy.price}</span>
            </div>
            <div className="pi-row">
              <span>Buyer pays, all-in</span>
              <b>{pricingCopy.buyer}</b>
            </div>
            <div className="pi-row">
              <span>You get</span>
              <span>{pricingCopy.you}</span>
            </div>
          </div>
        </section>
        <section className="pi-card">
          <h2>Free events</h2>
          <p className="pi-copy">
            First 100 tickets free. Then {pricingCopy.pack.a} a ticket in packs: 50 for {pricingCopy.pack.b}, 100 for {pricingCopy.pack.c}, 150 for{" "}
            {pricingCopy.pack.d}, 250 for {pricingCopy.pack.e} (includes the 1.95% payment fee). Email free; WhatsApp {pricingCopy.pack.a} a ticket plus 1.95%.
          </p>
        </section>
        <p className="pi-note">
          Payouts 72 hours after your event ends. New organisers start with a {pricingCopy.cap} limit across all events. Fees are non-refundable.
        </p>
      </div>
      <div className="pi-bar">
        <SiteLink className="pi-btn tall" href="/#sell">
          Sell tickets
        </SiteLink>
      </div>
      <aside className="pi-card pi-aside">
        <h2>Still stuck?</h2>
        <p className="pi-copy">Chat with us on WhatsApp or send a message. We reply within a day.</p>
        <SiteLink className="pi-btn" href="/contact">
          Contact us
        </SiteLink>
      </aside>
      </div>
    </PublicInfoChrome>
  );
}

export function GateScreen() {
  return (
    <PublicInfoChrome>
      <div className="pi-split pi-wide">
      <div className="pi-body">
        <h1 className="pi-h">Scan tickets with any phone</h1>
        <p className="pi-lead">No app to install. Works with no internet at the gate.</p>
        <div className="pi-scan" aria-hidden="true">
          <svg viewBox="0 0 72 72" width="72" height="72">
            <path d="M8 28V12h16M48 12h16v16M64 44v16H48M24 60H8V44" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
            <path d="M22 36h28" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          </svg>
        </div>
        <ul className="pi-list">
          <li>
            <GateIcon kind="people" />
            <span>Organisers add gate staff by email or phone. Each gets a private link and a one-time code.</span>
          </li>
          <li>
            <GateIcon kind="down" />
            <span>Staff open the link once online to download the guest list.</span>
          </li>
          <li>
            <GateIcon kind="scan" />
            <span>Scan offline. Green, red or amber in under a second.</span>
          </li>
          <li>
            <GateIcon kind="key" />
            <span>No QR? Type the backup code or find the guest by name.</span>
          </li>
        </ul>
      </div>
      <div className="pi-bar">
        <SiteLink className="pi-btn tall" href="/#sell">
          Sell tickets
        </SiteLink>
      </div>
      </div>
    </PublicInfoChrome>
  );
}

export function ContactScreen({ sent = false, siteKey }: { sent?: boolean; siteKey?: string }) {
  const [done, setDone] = useState(sent);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const email = "ama.mensah@gmail.com";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: String(form.get("email") ?? ""),
          topic: String(form.get("topic") ?? ""),
          message: String(form.get("message") ?? ""),
          turnstileToken: tokenFrom(event.currentTarget, siteKey),
        }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(body.message ?? "That message didn't send. Try again.");
        return;
      }
      setDone(true);
    } catch {
      setError("That message didn't send. Try again.");
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <PublicInfoChrome>
        <div className="pi-sent-wrap pi-split">
          <div className="pi-body pi-sent">
            <span className="pi-check" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M5 12.5 10 17l9-10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <h1 className="pi-h">Message sent</h1>
            <p className="pi-lead" role="status">
              We&apos;ll reply to {email} within a day. Faster on WhatsApp.
            </p>
          </div>
          <div className="pi-sent-actions">
            <SiteLink className="pi-btn" href="/">
              Back to events
            </SiteLink>
            <SiteLink className="pi-btn quiet" href="/help">
              Help centre
            </SiteLink>
          </div>
        </div>
      </PublicInfoChrome>
    );
  }

  return (
    <PublicInfoChrome>
      <form className="pi-split pi-wide" onSubmit={onSubmit}>
        <div className="pi-body">
        <h1 className="pi-h">Contact us</h1>
        <p className="pi-lead">Fastest on WhatsApp. We reply within a few hours.</p>
        <a className="pi-btn sm" href="https://wa.me/233300000000">
          <ChatIcon /> WhatsApp +233 30 000 0000
        </a>
        <span className="pi-badge">PLACEHOLDER · real contacts to come</span>
        <label className="pi-label" htmlFor="contact-email">
          Your email
        </label>
        <input className="pi-field" id="contact-email" name="email" type="email" autoComplete="email" required defaultValue={email} />
        <label className="pi-label" htmlFor="contact-topic">
          Topic
        </label>
        <select className="pi-field" id="contact-topic" name="topic" defaultValue="My ticket">
          {CONTACT_TOPICS.map((topic) => (
            <option key={topic}>{topic}</option>
          ))}
        </select>
        <label className="pi-label" htmlFor="contact-message">
          Message
        </label>
        <textarea className="pi-field" id="contact-message" name="message" required rows={4} placeholder="How can we help?" />
        <p className="pi-note">
          Press: press@myticket.gh · Privacy: privacy@myticket.gh
        </p>
        {error ? (
          <p className="pi-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <div className="pi-bar">
        <button className="pi-btn tall" type="submit" disabled={pending}>
          {pending ? "Sending" : "Send message"}
        </button>
      </div>
      </form>
    </PublicInfoChrome>
  );
}

export function ReportScreen({ siteKey }: { siteKey?: string }) {
  const [reason, setReason] = useState<string>(REPORT_REASONS[0].value);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/report", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          event: String(form.get("event") ?? ""),
          type: reason,
          details: String(form.get("details") ?? ""),
          contact: String(form.get("email") ?? ""),
          turnstileToken: tokenFrom(event.currentTarget, siteKey),
        }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(body.message ?? "That report didn't send. Try again.");
        return;
      }
      setSent(true);
    } catch {
      setError("That report didn't send. Try again.");
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <PublicInfoChrome>
        <div className="pi-sent-wrap">
          <div className="pi-body pi-sent">
            <span className="pi-check" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M5 12.5 10 17l9-10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <h1 className="pi-h">Report sent</h1>
            <p className="pi-lead" role="status">
              Thank you. We&apos;ll reply to ama.mensah@gmail.com if we need more.
            </p>
          </div>
          <div className="pi-sent-actions">
            <SiteLink className="pi-btn" href="/">
              Back to events
            </SiteLink>
          </div>
        </div>
      </PublicInfoChrome>
    );
  }

  return (
    <PublicInfoChrome>
      <form className="pi-split pi-wide" onSubmit={onSubmit}>
        <div className="pi-body">
        <h1 className="pi-h">Report an event</h1>
        <p className="pi-lead">Tell us about an event that looks fake, unsafe or breaks our rules. Reports are private.</p>
        <label className="pi-label" htmlFor="report-event">
          Event link or name
        </label>
        <input className="pi-field" id="report-event" name="event" required defaultValue="myticket.gh/e/accra-sunset-sessions" />
        <p className="pi-label" id="report-reason-label">
          What&apos;s wrong?
        </p>
        <div className="pi-reasons" role="group" aria-labelledby="report-reason-label">
          {REPORT_REASONS.map((item) => (
            <button key={item.value} type="button" className="pi-reason" aria-pressed={reason === item.value} onClick={() => setReason(item.value)}>
              {item.label}
            </button>
          ))}
        </div>
        <label className="pi-label" htmlFor="report-details">
          Details
        </label>
        <textarea className="pi-field pi-details" id="report-details" name="details" required rows={4} placeholder="What happened? Add dates, names or links." />
        <label className="pi-label" htmlFor="report-email">
          Your email (so we can reply)
        </label>
        <input className="pi-field" id="report-email" name="email" type="email" required defaultValue="ama.mensah@gmail.com" />
        <p className="pi-note">Lost money? Also report it to your MoMo provider or bank straight away.</p>
        {error ? (
          <p className="pi-error" role="alert">
            {error}
          </p>
        ) : null}
        </div>
        <div className="pi-bar">
          <button className="pi-btn tall" type="submit" disabled={pending}>
            {pending ? "Sending" : "Send report"}
          </button>
        </div>
      </form>
    </PublicInfoChrome>
  );
}

function GateIcon({ kind }: { kind: "people" | "down" | "scan" | "key" }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const };
  let glyph: ReactNode;
  switch (kind) {
    case "people":
      glyph = (
        <svg viewBox="0 0 24 24" width="16" height="16">
          <circle cx="9" cy="8" r="2.2" {...common} />
          <path d="M5 16c.4-2 2-3 4-3s3.6 1 4 3M16 8.2a2 2 0 1 1 0 .1M16 13c1.6.3 2.8 1.3 3.2 3" {...common} />
        </svg>
      );
      break;
    case "down":
      glyph = (
        <svg viewBox="0 0 24 24" width="16" height="16">
          <path d="M12 5v10M8 12l4 4 4-4" {...common} />
        </svg>
      );
      break;
    case "scan":
      glyph = (
        <svg viewBox="0 0 24 24" width="16" height="16">
          <path d="M4 9V6h3M17 6h3v3M20 15v3h-3M7 18H4v-3M8 12h8" {...common} />
        </svg>
      );
      break;
    case "key":
      glyph = (
        <svg viewBox="0 0 24 24" width="16" height="16">
          <rect x="6" y="4" width="12" height="16" rx="2" {...common} />
          <path d="M9 8h6M9 12h6" {...common} />
        </svg>
      );
      break;
    default: {
      const never: never = kind;
      return never;
    }
  }
  return (
    <span className="pi-dot" aria-hidden="true">
      {glyph}
    </span>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M16 16.5 20 20.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M5 16.5V7.5A2.5 2.5 0 0 1 7.5 5h9A2.5 2.5 0 0 1 19 7.5v6A2.5 2.5 0 0 1 16.5 16H9L5 19.5Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="4" y="6" width="16" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="m5 8 7 5 7-5" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function Chevron() {
  return (
    <span className="pi-chev" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="18" height="18">
        <path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </span>
  );
}

function HubIcon({ name }: { name: string }) {
  const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (name === "/refunds") {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <rect x="2" y="5" width="20" height="14" rx="2" {...stroke} />
        <path d="M2 10h20" {...stroke} />
      </svg>
    );
  }
  if (name === "/pricing") {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <rect x="2" y="7" width="20" height="14" rx="2" {...stroke} />
        <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" {...stroke} />
      </svg>
    );
  }
  if (name === "/gate-scanner") {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10" {...stroke} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2ZM13 5v2M13 17v2M13 11v2" {...stroke} />
    </svg>
  );
}

export function frameScreen(id: PublicInfoId, siteKey?: string): ReactNode {
  switch (id) {
    case "lg1":
      return <TermsScreen />;
    case "lg2":
      return <PrivacyScreen />;
    case "lg3":
      return <RefundsScreen />;
    case "ck1":
      return <CookiesScreen />;
    case "hp1":
      return <HelpScreen />;
    case "fq1":
      return <FaqScreen />;
    case "pr1":
      return <PricingScreen />;
    case "ct1":
      return <ContactScreen siteKey={siteKey} />;
    case "ct2":
      return <ContactScreen sent siteKey={siteKey} />;
    case "gs1":
      return <GateScreen />;
    case "rp2":
      return <ReportScreen siteKey={siteKey} />;
    default: {
      const never: never = id;
      return never;
    }
  }
}
