import Link from "next/link";
import type { ReactNode } from "react";

import { footerHref, headerHref, prefetchTarget } from "@/lib/nav/public-links";
import "@/styles/auth-find.css";

import { BackIcon, ChevronIcon, HelpIcon, SearchIcon, SlidersIcon } from "./icons";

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

const FEATURED = [
  { art: "af-ink", title: "ACCRA\nSUNSET\nSESSIONS", when: "SAT 19 DEC · 4 PM", name: "Accra Sunset Sessions", where: "Skybar 25 · by Kasa Collective", price: "from GH¢ 271.80" },
  { art: "af-gold", title: "KUMASI\nHIGHLIFE", when: "SAT 12 DEC · 7 PM", name: "Kumasi Highlife Night", where: "Kumasi Cultural Centre · by Ashanti Sounds", price: "from GH¢ 55.58" },
  { art: "af-green", title: "TAKORADI\nBEACH JAM", when: "SAT 19 DEC · 1 PM", name: "Takoradi Beach Jam", where: "Harbour View Beach · by West Vibes", price: "from GH¢ 88.02" },
];

const WEEKEND = [
  { art: "af-gold", mark: "LOL", when: "Sat 5 Dec · 8 PM", name: "Laugh Out Loud Accra", where: "National Theatre", price: "GH¢ 131.26" },
  { art: "af-green", mark: "ART", when: "Sat 5 Dec · 2 PM", name: "Jamestown Art Walk", where: "Jamestown Lighthouse", price: "Free" },
  { art: "af-ink", mark: "AFRO", when: "Sun 6 Dec · 11 AM", name: "Afrobeats Brunch", where: "Osu", price: "GH¢ 88.02" },
  { art: "af-ember", mark: "HOK", when: "Sun 6 Dec · 3 PM", name: "Hearts of Oak vs Kotoko", where: "Accra Sports Stadium", price: "GH¢ 55.58" },
  { art: "af-green", mark: "YOGA", when: "Sat 5 Dec · 7 AM", name: "Beach Yoga", where: "Labadi Beach", price: "Free" },
  { art: "af-gold", mark: "JAM", when: "Sat 5 Dec · 9 PM", name: "Jollof & Jams", where: "Labone", price: "Sold out" },
];

export function FrontDoorFooter() {
  return (
    <footer className="af-foot">
      <div className="af-foot-grid">
        <div>
          <p className="af-brand">My Ticket</p>
          <p>Tickets that can&apos;t be faked. Made in Ghana.</p>
          <div className="af-social">
            <span>IG</span>
            <span>X</span>
            <span>TikTok</span>
            <span>WhatsApp</span>
          </div>
          <p className="af-handle">
            @myticket.gh <span>PLACEHOLDER</span>
          </p>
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
      <div className="af-foot-end">
        <span>© 2026 My Ticket · Accra · Kumasi · Tema · Takoradi</span>
        <span className="af-pays">
          <i>MTN MoMo</i>
          <i>Telecel</i>
          <i>AT</i>
          <i>VISA</i>
          <i>Paystack</i>
        </span>
      </div>
    </footer>
  );
}

export function DiscoverBehind() {
  return (
    <>
      <header className="af-homehead">
        <Link className="af-word" href="/">
          My Ticket
        </Link>
        <span className="af-grow" />
        <Link className="af-sell" href="/#sell">
          Sell tickets
        </Link>
        <Link className="af-signin" href="/auth/sign-in">
          Sign in
        </Link>
      </header>
      <div className="af-phonehome" aria-hidden="true">
        <h2>
          What&apos;s on in
          <br />
          <em>Accra</em>
        </h2>
        <div className="af-search">
          <SearchIcon />
          <span>Search events, artists, venues</span>
          <span className="af-filters">
            <SlidersIcon />
            <span className="af-count">2</span>
          </span>
        </div>
        <div className="af-poster">
          ACCRA
          <br />
          SUNSET
          <br />
          SESSIONS
        </div>
      </div>
      <div className="af-deskhome" aria-hidden="true">
        <h2>Discover events</h2>
        <p className="af-kicker">Concerts, church programmes, parties and conferences across Ghana. All-in prices, pay with MoMo, ticket on your phone.</p>
        <div className="af-chips">
          <span className="af-chip af-on">Accra</span>
          <span className="af-chip">Kumasi</span>
          <span className="af-chip">Tema</span>
          <span className="af-chip">Takoradi</span>
          <span className="af-chip-rule" />
          <span className="af-chip">Tonight</span>
          <span className="af-chip af-on">This weekend</span>
          <span className="af-chip">Next week</span>
          <span className="af-chip">Pick a date</span>
        </div>
        <section className="af-section">
          <div className="af-sh">
            <h3>Featured</h3>
            <span>Paid placement by organisers</span>
          </div>
          <div className="af-cards">
            {FEATURED.map((event) => (
              <article className="af-event" key={event.name}>
                <div className={`af-art ${event.art}`}>
                  <span className="af-spons">Featured</span>
                  {event.title}
                </div>
                <p className="af-when">{event.when}</p>
                <p>
                  <b>{event.name}</b>
                </p>
                <p>{event.where}</p>
                <p>{event.price}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="af-section">
          <div className="af-sh">
            <h3>This weekend in Accra</h3>
            <span>View all →</span>
          </div>
          <div className="af-weekend">
            {WEEKEND.map((event) => (
              <article className="af-drow" key={event.name}>
                <div className={`af-pp ${event.art}`}>{event.mark}</div>
                <div>
                  <p className="af-when">{event.when}</p>
                  <p>
                    <b>{event.name}</b>
                  </p>
                  <p>{event.where}</p>
                  <p className={event.price === "Free" ? "af-free" : undefined}>{event.price}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
        <section className="af-section">
          <h3>Browse by category</h3>
          <div className="af-cats">
            {[
              ["Music", "42 events"],
              ["Party", "31 events"],
              ["Church", "18 events"],
              ["Conference", "12 events"],
              ["Comedy", "9 events"],
              ["Sports", "7 events"],
              ["Arts", "11 events"],
              ["Free", "24 events"],
            ].map(([name, count]) => (
              <div className="af-cat" key={name}>
                {name}
                <span>{count}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="af-section">
          <h3>Explore cities</h3>
          <div className="af-cities">
            {[
              ["AC", "Accra", "86 events"],
              ["KU", "Kumasi", "29 events"],
              ["TE", "Tema", "14 events"],
              ["TA", "Takoradi", "11 events"],
            ].map(([mark, city, count]) => (
              <div className="af-city" key={city}>
                <i>{mark}</i>
                <div>
                  <b>{city}</b>
                  <span>{count}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="af-section af-panels">
          <div className="af-panel af-host">
            <h3>Host your event</h3>
            <p>Free events in minutes. Paid tickets with MoMo or card, paid out 72 hours after your event. Buyers pay the fees, you keep your full ticket price.</p>
            <div className="af-host-actions">
              <span>Sell tickets</span>
              <span>See pricing</span>
            </div>
          </div>
          <div className="af-panel">
            <h3>Pay the way Ghana pays</h3>
            <p>Prices include all fees. No surprises at checkout.</p>
            <div className="af-pays af-pays-inline">
              <i>MTN MoMo</i>
              <i>Telecel Cash</i>
              <i>AT Money</i>
              <i>VISA</i>
            </div>
            <p>
              <b>Secured by Paystack</b>
            </p>
          </div>
        </section>
        <section className="af-section af-faqwrap">
          <div>
            <h3>Questions</h3>
            <div className="af-qs">
              <div className="af-q">
                How do I pay with MoMo?
                <p>Pick your tickets, enter your MoMo number and approve the prompt on your phone. Your ticket appears straight away and is emailed to you.</p>
              </div>
              <div className="af-q">Do I need an account?</div>
              <div className="af-q">Is the price final?</div>
              <div className="af-q">
                Can I get a refund?
                <p>If the event is cancelled, you get the ticket price back to the same Mobile Money wallet or card you paid with. Mobile Money refunds go back within 14 working days to the wallet you paid with. Card refunds go back to the card you paid with. Fees are never refunded. You can&apos;t get a refund if you simply change your mind — transfer your ticket to a friend instead.</p>
              </div>
              <div className="af-q">How do I sell tickets?</div>
            </div>
          </div>
          <div className="af-helpstack">
            <div className="af-helpcard">
              <b>WhatsApp us</b>
              <span>+233 30 000 0000 PLACEHOLDER</span>
            </div>
            <div className="af-helpcard">
              <b>Find my tickets</b>
              <span>We&apos;ll send a link to your email or phone</span>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

export function FrontDoorShell({
  preview = false,
  layout = "narrow",
  phoneTitle,
  deskTitle,
  current = "discover",
  showSignIn = false,
  onBack,
  backHref,
  children,
  bar,
  sheet = false,
}: {
  preview?: boolean;
  layout?: "wide" | "narrow";
  phoneTitle?: string;
  deskTitle?: string;
  current?: "discover" | "tickets";
  showSignIn?: boolean;
  onBack?: () => void;
  backHref?: string;
  children: ReactNode;
  bar?: ReactNode;
  sheet?: boolean;
}) {
  const back = onBack ? (
    <button type="button" className="af-iconbtn" aria-label="Back" onClick={onBack}>
      <BackIcon />
    </button>
  ) : (
    <Link className="af-iconbtn" aria-label="Back" href={backHref ?? "/"}>
      <BackIcon />
    </Link>
  );

  return (
    <div
      className="af-root"
      data-preview={preview ? "true" : "false"}
      data-layout={layout}
      data-sheet={sheet ? "true" : "false"}
    >
      <div className="af-chrome" />
      {sheet ? (
        <>
          <header className="af-nav">
            <Link className="af-word" href="/">
              My Ticket
            </Link>
            <Link className="af-on" href={headerHref.explore}>
              Discover
            </Link>
            <Link href={headerHref.ticket}>My tickets</Link>
            <Link href="/?city=Accra">
              Accra <ChevronIcon />
            </Link>
            <span className="af-grow" />
            <Link className="af-nav-search" href="/search">
              Search events
            </Link>
            <Link className="af-sell" href="/#sell">
              Sell tickets
            </Link>
          </header>
          <DiscoverBehind />
        </>
      ) : (
        <>
          <header className="af-nav">
            <Link className="af-word" href="/">
              My Ticket
            </Link>
            <Link className={current === "discover" ? "af-on" : undefined} href={headerHref.explore}>
              Discover
            </Link>
            <Link className={current === "tickets" ? "af-on" : undefined} href={headerHref.ticket}>
              My tickets
            </Link>
            <Link href="/?city=Accra">
              Accra <ChevronIcon />
            </Link>
            <span className="af-grow" />
            <Link className="af-nav-search" href="/search">
              Search events
            </Link>
            <Link className="af-sell" href="/#sell">
              Sell tickets
            </Link>
            {showSignIn ? (
              <Link className="af-signin" href="/auth/sign-in">
                Sign in
              </Link>
            ) : null}
          </header>
          <div className="af-phonebar">
            {back}
            {phoneTitle ? <h1>{phoneTitle}</h1> : <span className="af-grow" />}
            <span style={{ width: 44 }} />
          </div>
        </>
      )}
      {sheet ? null : (
        <main className="af-main">
          <div className="af-column">
            <div className="af-deskback">
              {back}
              <h1>{deskTitle ?? phoneTitle ?? ""}</h1>
            </div>
            {children}
          </div>
        </main>
      )}
      {sheet ? children : null}
      {bar ? <div className="af-bar">{bar}</div> : null}
      {sheet ? <FrontDoorFooter /> : <FrontDoorFooter />}
    </div>
  );
}

export function HelpLine() {
  return (
    <p className="af-assist">
      <HelpIcon />
      <span>
        Need help? <Link href={footerHref.help}>Help centre</Link>
      </span>
    </p>
  );
}
