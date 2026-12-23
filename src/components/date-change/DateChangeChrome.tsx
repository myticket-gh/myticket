import Link from "next/link";
import type { ReactNode } from "react";

import { PageChrome } from "@/components/shell/PageChrome";
import { prefetchTarget } from "@/lib/nav/public-links";

export function DateChangeStatusBar() {
  return (
    <div className="dc-status" aria-hidden="true">
      <span>9:41</span>
      <span className="dc-status-icons">
        <svg viewBox="0 0 18 12" width="18" height="12">
          <rect x="0" y="7" width="3" height="5" rx="0.6" />
          <rect x="4.5" y="5" width="3" height="7" rx="0.6" />
          <rect x="9" y="2.5" width="3" height="9.5" rx="0.6" />
          <rect x="13.5" y="0" width="3" height="12" rx="0.6" />
        </svg>
        <svg viewBox="0 0 16 12" width="16" height="12">
          <path d="M8 9.6a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Zm0-3.3c1.5 0 2.9.6 3.9 1.6l-1.2 1.2A3.7 3.7 0 0 0 8 8.1c-1 0-2 .4-2.7 1.1L4.1 8A5.5 5.5 0 0 1 8 6.3Zm0-3.4c2.4 0 4.6 1 6.2 2.6L13 6.7A6.8 6.8 0 0 0 8 4.7c-1.9 0-3.6.8-4.9 2L1.8 5.5A8.6 8.6 0 0 1 8 2.9Z" />
        </svg>
        <svg viewBox="0 0 25 12" width="25" height="12">
          <rect x="0.6" y="0.6" width="21" height="10.8" rx="2.4" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <rect className="dc-status-battery" x="2.2" y="2.2" width="16.4" height="7.6" rx="1.4" />
          <rect x="22.4" y="3.6" width="1.8" height="4.8" rx="0.6" />
        </svg>
      </span>
    </div>
  );
}

export function DateChangeUrlBar({ url }: { url: string }) {
  return (
    <div className="dc-url" aria-hidden="true">
      <svg viewBox="0 0 12 12" width="12" height="12">
        <rect x="2.2" y="5.2" width="7.6" height="5.4" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.2" />
        <path d="M4 5.2V3.8a2 2 0 0 1 4 0v1.4" fill="none" stroke="currentColor" strokeWidth="1.2" />
      </svg>
      {url}
    </div>
  );
}

export function DateChangeDeskChrome({ url }: { url: string }) {
  return (
    <div className="dc-chrome" aria-hidden="true">
      <div className="dc-dots">
        <span />
        <span />
        <span />
      </div>
      <div className="dc-addr">{url}</div>
    </div>
  );
}

export function DateChangeDeskNav({ live = false }: { live?: boolean }) {
  if (!live) {
    return (
      <nav className="dc-dnav" aria-label="My Ticket">
        <span className="dc-wordmark">My Ticket</span>
        <span className="dc-lk">Discover</span>
        <span className="dc-lk dc-lk-on">My tickets</span>
        <span className="dc-lk">Accra ▾</span>
        <span className="dc-dnav-grow" />
        <div className="dc-search">Search events</div>
        <span className="dc-sell">Sell tickets</span>
        <span className="dc-ama">Ama</span>
      </nav>
    );
  }
  return (
    <nav className="dc-dnav" aria-label="My Ticket">
      <Link className="dc-wordmark" href="/">
        My Ticket
      </Link>
      <Link className="dc-lk" href="/search">
        Discover
      </Link>
      <Link className="dc-lk dc-lk-on" href="/find">
        My tickets
      </Link>
      <Link className="dc-lk" href="/search">
        Accra ▾
      </Link>
      <span className="dc-dnav-grow" />
      <Link className="dc-search" href="/search">
        Search events
      </Link>
      <Link className="dc-sell" href="/organizer">
        Sell tickets
      </Link>
      <Link className="dc-ama" href="/account/settings">
        Ama
      </Link>
    </nav>
  );
}

function FootItem({ live, href, children }: { live: boolean; href: string; children: string }) {
  if (live) {
    return (
      <Link href={href} prefetch={prefetchTarget(href) ? undefined : false}>
        {children}
      </Link>
    );
  }
  return <span>{children}</span>;
}

export function DateChangeDeskFooter({ live = false }: { live?: boolean }) {
  return (
    <footer className="dc-dfoot">
      <div className="dc-dfoot-grid">
        <div>
          <div className="dc-wordmark">My Ticket</div>
          <p className="dc-dfoot-tag">
            Tickets that can&apos;t be faked.
            <br />
            Made in Ghana.
          </p>
          <div className="dc-soc">
            <span>IG</span>
            <span>X</span>
            <span>TikTok</span>
            <span>WhatsApp</span>
          </div>
          <p className="dc-dfoot-handle">
            @myticket.gh <span className="dc-ph-tag">PLACEHOLDER</span>
          </p>
        </div>
        <div>
          <h2>Discover</h2>
          <FootItem live={live} href="/search">
            Browse events
          </FootItem>
          <FootItem live={live} href="/#weekend">
            This weekend
          </FootItem>
          <FootItem live={live} href="/search?price=free">
            Free events
          </FootItem>
          <FootItem live={live} href="/find">
            Find my tickets
          </FootItem>
        </div>
        <div>
          <h2>Cities</h2>
          <FootItem live={live} href="/search">
            Accra
          </FootItem>
          <FootItem live={live} href="/search">
            Kumasi
          </FootItem>
          <FootItem live={live} href="/search">
            Tema
          </FootItem>
          <FootItem live={live} href="/search">
            Takoradi
          </FootItem>
        </div>
        <div>
          <h2>Organisers</h2>
          <FootItem live={live} href="/organizer">
            Sell tickets
          </FootItem>
          <FootItem live={live} href="/pricing">
            Pricing
          </FootItem>
          <FootItem live={live} href="/featured">
            Get featured
          </FootItem>
          <FootItem live={live} href="/gate-scanner">
            Gate scanner
          </FootItem>
        </div>
        <div>
          <h2>Help</h2>
          <FootItem live={live} href="/help">
            Help centre
          </FootItem>
          <FootItem live={live} href="/faqs">
            FAQs
          </FootItem>
          <FootItem live={live} href="/contact">
            Contact us
          </FootItem>
          <FootItem live={live} href="/refunds">
            Refund policy
          </FootItem>
          <FootItem live={live} href="/report">
            Report an event
          </FootItem>
        </div>
        <div>
          <h2>Legal</h2>
          <FootItem live={live} href="/terms">
            Terms
          </FootItem>
          <FootItem live={live} href="/privacy">
            Privacy
          </FootItem>
          <FootItem live={live} href="/cookies">
            Cookies
          </FootItem>
          <FootItem live={live} href="/account/delete">
            Delete my data
          </FootItem>
        </div>
      </div>
      <div className="dc-dfoot-rule" />
      <div className="dc-dfoot-base">
        <span>© 2026 My Ticket · Accra · Kumasi · Tema · Takoradi</span>
        <span className="dc-pay">
          <span className="dc-pay-mtn">MTN MoMo</span>
          <span className="dc-pay-tel">Telecel</span>
          <span className="dc-pay-at">AT</span>
          <span className="dc-pay-visa">VISA</span>
          <span className="dc-pay-ps">Paystack</span>
        </span>
      </div>
    </footer>
  );
}

export function DateChangeShell({
  preview,
  phoneUrl,
  deskUrl,
  children,
  aside,
}: {
  preview: boolean;
  phoneUrl: string;
  deskUrl: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  const body = (
    <div className="dc-root" data-preview={preview ? "true" : undefined}>
      {preview ? <DateChangeStatusBar /> : null}
      {preview ? <DateChangeUrlBar url={phoneUrl} /> : null}
      {preview ? <DateChangeDeskChrome url={deskUrl} /> : null}
      {preview ? <DateChangeDeskNav /> : null}
      <main className="dc-main">
        <div className="dc-main-inner">
          <div className="dc-col">{children}</div>
          {aside ? <aside className="dc-aside">{aside}</aside> : null}
        </div>
      </main>
      {preview ? <DateChangeDeskFooter /> : null}
    </div>
  );
  if (preview) return body;
  return <PageChrome>{body}</PageChrome>;
}
