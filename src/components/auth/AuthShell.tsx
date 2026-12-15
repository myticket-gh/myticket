import Link from "next/link";
import type { ReactNode } from "react";

import { footerHref, headerHref, prefetchTarget } from "@/lib/nav/public-links";
import "@/styles/sign-in.css";

import { BackIcon, ChevronIcon, SearchIcon } from "./icons";

export type ShellNav = "public" | "signed" | "setup";

const FOOTER: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Discover",
    links: [
      { label: "Browse events", href: footerHref.browse },
      { label: "This weekend", href: footerHref.weekend },
      { label: "Free events", href: footerHref.free },
      { label: "Find my tickets", href: footerHref.find },
    ],
  },
  {
    title: "Cities",
    links: [
      { label: "Accra", href: "/?city=Accra" },
      { label: "Kumasi", href: "/?city=Kumasi" },
      { label: "Tema", href: "/?city=Tema" },
      { label: "Takoradi", href: "/?city=Takoradi" },
    ],
  },
  {
    title: "Organisers",
    links: [
      { label: "Sell tickets", href: "/#sell" },
      { label: "Pricing", href: footerHref.pricing },
      { label: "Get featured", href: footerHref.featured },
      { label: "Gate scanner", href: footerHref.scanner },
    ],
  },
  {
    title: "Help",
    links: [
      { label: "Help centre", href: footerHref.help },
      { label: "FAQs", href: footerHref.faqs },
      { label: "Contact us", href: footerHref.contact },
      { label: "Refund policy", href: footerHref.refunds },
      { label: "Report an event", href: footerHref.report },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Terms", href: footerHref.terms },
      { label: "Privacy", href: footerHref.privacy },
      { label: "Cookies", href: footerHref.cookies },
      { label: "Delete my data", href: footerHref.deleteData },
    ],
  },
];

export function AuthShell({
  preview = false,
  nav,
  layout = "wide",
  phoneTitle,
  step,
  onBack,
  signedName,
  children,
  bar,
}: {
  preview?: boolean;
  nav: ShellNav;
  layout?: "wide" | "narrow";
  phoneTitle?: string;
  step?: string;
  onBack?: () => void;
  signedName?: string;
  children: ReactNode;
  bar?: ReactNode;
}) {
  const back = (
    <button type="button" className="si-iconbtn" aria-label="Back" onClick={onBack}>
      <BackIcon />
    </button>
  );

  return (
    <div className="si-root" data-preview={preview ? "true" : "false"} data-layout={layout}>
      <div className="si-chrome" />
      {nav === "setup" ? (
        <header className="si-deskbar">
          <Link className="si-word" href="/">
            My Ticket
          </Link>
          <span className="si-muted-label">Setting up your account</span>
        </header>
      ) : (
        <header className="si-nav">
          <Link className="si-word" href="/">
            My Ticket
          </Link>
          <Link className="si-on" href={headerHref.explore}>
            Discover
          </Link>
          <Link href={headerHref.ticket}>My tickets</Link>
          <Link href="/?city=Accra">
            Accra <ChevronIcon />
          </Link>
          <span className="si-grow" />
          <Link className="si-nav-search" href="/search">
            <SearchIcon />
            <span>Search events</span>
          </Link>
          <Link className="si-sell" href="/#sell">
            Sell tickets
          </Link>
          {nav === "signed" ? <span className="si-pill">{signedName || "You"}</span> : null}
        </header>
      )}
      <div className="si-phonebar">
        {back}
        {phoneTitle ? <h1>{phoneTitle}</h1> : <span className="si-grow" />}
        <span className="si-step">{step ?? ""}</span>
      </div>
      <main className="si-main">
        <div className="si-column">
          {nav !== "public" ? (
            <div className="si-deskhead">
              {back}
              <h1>{phoneTitle}</h1>
              {step ? <span className="si-step">{step}</span> : null}
            </div>
          ) : null}
          {children}
        </div>
      </main>
      {bar ? <div className="si-bar">{bar}</div> : null}
      <footer className="si-foot">
        <div className="si-foot-grid">
          <div>
            <p className="si-brand">My Ticket</p>
            <p>Tickets that can&apos;t be faked. Made in Ghana.</p>
            <div className="si-social">
              <span>IG</span>
              <span>X</span>
              <span>TikTok</span>
              <span>WhatsApp</span>
            </div>
          </div>
          {FOOTER.map((column) => (
            <div key={column.title}>
              <h2>{column.title.toUpperCase()}</h2>
              <ul>
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} prefetch={prefetchTarget(link.href) ? undefined : false}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="si-foot-end">
          <span>© 2026 My Ticket · Accra · Kumasi · Tema · Takoradi</span>
          <span className="si-pays">
            <i>MTN MoMo</i>
            <i>Telecel</i>
            <i>AT</i>
            <i>VISA</i>
            <i>Paystack</i>
          </span>
        </div>
      </footer>
    </div>
  );
}
