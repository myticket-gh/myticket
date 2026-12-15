"use client";

import { useEffect, useState } from "react";

import { EventShell } from "@/components/event/EventShell";
import { ConfirmView, type ConfirmModel } from "@/components/checkout/ConfirmView";
import { BuyerSheet } from "@/components/ticket/BuyerSheet";
import { AlertIcon, BackIcon, CheckIcon, GoogleMark, PlusIcon, RefreshIcon, ShareIcon, TicketMark, WalletIcon } from "@/components/ticket/icons";
import { PassScreen } from "@/components/ticket/PassScreen";
import { TicketStateView } from "@/components/ticket/TicketStateView";
import { qrSvg } from "@/lib/tickets/qr";
import type { BuyerPreviewId } from "@/lib/tickets/buyer-preview";

const EVENT = "Accra Sunset Sessions";
const WHEN = "Sat 19 Dec · 4 PM";
const WHEN_LONG = "Sat 19 Dec, 4 PM";

export function BuyerPreview({ id, ticketCount }: { id: BuyerPreviewId; ticketCount?: number }) {
  switch (id) {
    case "s06":
    case "s06a":
    case "free":
    case "s06L":
    case "s06R":
    case "duplicate":
      return <ConfirmPreview id={id} />;
    case "pw1":
    case "pw1a":
      return <HomeTipPreview android={id === "pw1a"} />;
    case "a12":
      return <AccountPreview />;
    case "w1":
    case "w1a":
      return <WalletPreview google={id === "w1a"} />;
    case "s07":
    case "s07a":
    case "mt1":
    case "s07m":
      return <PassPreview id={id} ticketCount={ticketCount} />;
    case "mt2":
      return <CrewPreview />;
    case "tk1":
    case "tk2":
    case "tk3":
    case "tk4":
    case "tk5":
    case "tk6":
    case "tk7":
    case "pass-missing":
    case "pass-error":
      return (
        <EventShell>
          <TicketPreview id={id} />
        </EventShell>
      );
    default: {
      const neverId: never = id;
      return neverId;
    }
  }
}

function useWideLabel(phone: string): string {
  const [label, setLabel] = useState(phone);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1024px)");
    const apply = () => setLabel(wide.matches ? "Send the Wallet pass to my phone" : phone);
    apply();
    wide.addEventListener("change", apply);
    return () => wide.removeEventListener("change", apply);
  }, [phone]);
  return label;
}

function ConfirmPreview({ id }: { id: "s06" | "s06a" | "free" | "s06L" | "s06R" | "duplicate" }) {
  const apple = useWideLabel("Add to Apple Wallet");
  const google = useWideLabel("Add to Google Wallet");
  const paid = {
    buyerName: "Ama Mensah",
    title: EVENT,
    tierName: "General Admission",
    whenShort: WHEN,
    venue: "Skybar 25",
    count: 1,
    totalPesewas: 27180,
    network: "MTN MoMo",
    email: "ama.mensah@gmail.com",
    whatsapp: "024 ••• 0142",
    ticketHref: "/preview/g1/s07",
    saved: true,
  };
  const model: ConfirmModel =
    id === "free"
      ? { ...paid, kind: "free", totalPesewas: 0, network: undefined, email: undefined, whatsapp: undefined, wallet: null }
      : id === "s06L"
        ? {
            kind: "late_paid",
            buyerName: "Ama Mensah",
            title: EVENT,
            tierName: "General",
            whenShort: WHEN,
            count: 1,
            totalPesewas: 27180,
            network: "MTN MoMo",
            sentLine: "Sent to ama.mensah@gmail.com and WhatsApp.",
            ticketHref: "/preview/g1/s07",
            wallet: { label: apple },
            slug: "accra-sunset-sessions",
          }
        : id === "s06R"
          ? {
              kind: "late_refund",
              title: EVENT,
              ticketPesewas: 25000,
              feePesewas: 2180,
              network: "MoMo •• 0142",
              slug: "accra-sunset-sessions",
              ticketHref: "/search",
            }
          : id === "duplicate"
            ? {
                kind: "duplicate",
                totalPesewas: 27180,
                slug: "accra-sunset-sessions",
                ticketHref: "/preview/g1/s07",
              }
            : { ...paid, kind: "paid", wallet: { label: id === "s06a" ? google : apple } };
  const screen = id === "s06a" ? "s06a" : id;
  return (
    <EventShell>
      <main className="cf-page" data-buyer-screen={screen}>
        <ConfirmView model={model} />
      </main>
    </EventShell>
  );
}

function HomeTipPreview({ android }: { android: boolean }) {
  return (
    <EventShell>
      <main className="cf-page" data-buyer-screen={android ? "pw1a" : "pw1"}>
        <div className="cf-layout">
          <div className="cf-card">
            <span className="cf-thumb" aria-hidden="true">
              <span className="cf-thumb-a" />
              <span className="cf-thumb-b" />
            </span>
            <span>
              <span className="cf-card-title">{EVENT}</span>
              <span className="cf-card-meta">General · {WHEN}</span>
            </span>
          </div>
        </div>
        <BuyerSheet title="Keep My Ticket one tap away" onClose={() => undefined}>
          <p className="by-muted">
            {android
              ? "Install it to open your tickets like an app. It takes no space to speak of."
              : "Add it to your Home Screen to open your tickets like an app."}
          </p>
          {android ? (
            <>
              <div className="by-step">
                <PlusIcon />
                <span>
                  Tap <b>Install</b> below, then <b>Install</b> again in Chrome.
                </span>
              </div>
              <div className="by-step">
                <CheckIcon size={18} />
                <span>Your tickets open from the home screen, even with no internet.</span>
              </div>
            </>
          ) : (
            <>
              <div className="by-step">
                <ShareIcon />
                <span>
                  Tap <b>Share</b> at the bottom of Safari.
                </span>
              </div>
              <div className="by-step">
                <PlusIcon />
                <span>
                  Scroll and tap <b>Add to Home Screen</b>.
                </span>
              </div>
              <div className="by-step">
                <CheckIcon size={18} />
                <span>
                  Tap <b>Add</b>. Your tickets open from the icon, even offline.
                </span>
              </div>
            </>
          )}
          <div className="by-foot">
            {android ? (
              <button type="button" className="cf-btn cf-btn-primary">
                Install
              </button>
            ) : null}
            <button type="button" className="cf-btn cf-btn-quiet">
              Not now
            </button>
          </div>
        </BuyerSheet>
      </main>
    </EventShell>
  );
}

function AccountPreview() {
  return (
    <EventShell>
      <main className="cf-page" data-buyer-screen="a12">
        <div className="cf-layout" style={{ alignItems: "center", textAlign: "center" }}>
          <div className="cf-mark" style={{ width: 72, height: 72 }} aria-hidden="true">
            <CheckIcon size={38} />
          </div>
          <h1 className="cf-title" style={{ marginTop: 14 }}>
            You&apos;re going!
          </h1>
          <p className="cf-lead">
            2 × General Admission · {EVENT}
            <br />
            Paid GH¢ 543.60 with MTN MoMo
          </p>
        </div>
        <BuyerSheet
          title="Save these tickets to an account"
          leading={
            <span className="by-mark" aria-hidden="true">
              <TicketMark />
            </span>
          }
          onClose={() => undefined}
        >
          <p className="by-muted">Keep them if you change phones, see them on any device, and find receipts later. Takes 10 seconds.</p>
          <div className="by-foot">
            <button type="button" className="cf-btn cf-btn-secondary">
              Continue as kofi.d@gmail.com
            </button>
            <button type="button" className="cf-btn cf-btn-google">
              <GoogleMark />
              Continue with Google
            </button>
            <p className="by-muted">We&apos;ll email a 6-digit code. Your phone 024 ••• 7781 from checkout is saved to your profile.</p>
            <button type="button" className="cf-btn cf-btn-link">
              Not now · your tickets are also in your email
            </button>
          </div>
        </BuyerSheet>
      </main>
    </EventShell>
  );
}

function WalletPreview({ google }: { google: boolean }) {
  const label = useWideLabel(google ? "Add to Google Wallet" : "Add to Apple Wallet");
  return (
    <EventShell>
      <main className="tk-page" data-buyer-screen={google ? "w1a" : "w1"}>
        <div className="tk-bar">
          <button type="button" aria-label="Back" onClick={() => history.back()}>
            <BackIcon />
          </button>
          <p>Your ticket</p>
          <span className="pass-top-gap" />
        </div>
        <div className="tk-body">
          <div className="tk-row">
            <span className="cf-thumb" aria-hidden="true">
              <span className="cf-thumb-a" />
              <span className="cf-thumb-b" />
            </span>
            <span>
              <span className="cf-card-title">{EVENT}</span>
              <span className="cf-card-meta">General · {WHEN}</span>
            </span>
          </div>
        </div>
        <BuyerSheet title="Add a backup pass" onClose={() => undefined}>
          <p className="by-muted">Your live ticket in My Ticket stays your main ticket. The Wallet pass is a backup for when your phone is low or the app won&apos;t open.</p>
          <div className="by-step">
            <RefreshIcon />
            <span>
              <b>Live ticket:</b> the QR keeps changing, so screenshots won&apos;t scan.
            </span>
          </div>
          <div className="by-step">
            <WalletIcon />
            <span>
              <b>Wallet pass:</b> a fixed QR that works <b>once</b>. The first scan lets you in. Any later scan shows &quot;Already scanned&quot;.
            </span>
          </div>
          <div className="by-step">
            <AlertIcon />
            <span>Don&apos;t share or screenshot the Wallet pass. Whoever scans first gets in.</span>
          </div>
          <div className="by-foot">
            <button type="button" className="cf-btn cf-btn-wallet">
              <WalletIcon />
              {label}
            </button>
            <p className="by-muted">Wallet pass is a backup. Your live ticket here is safest.</p>
          </div>
        </BuyerSheet>
      </main>
    </EventShell>
  );
}

function PassPreview({ id, ticketCount }: { id: "s07" | "s07a" | "mt1" | "s07m"; ticketCount?: number }) {
  const [svg, setSvg] = useState("");
  const many = id === "mt1";
  const count = many ? Math.max(2, ticketCount ?? 2) : 1;
  const [selected, setSelected] = useState(many ? 1 : 0);
  const apple = useWideLabel("Add to Apple Wallet");
  const google = useWideLabel("Add to Google Wallet");
  const names = ["Ama Mensah", "Guest of Ama", "Guest of Kojo"];
  const tickets = Array.from({ length: count }, (_, index) => ({
    token: `preview-${index + 1}`,
    holderName: names[index] ?? `Guest ${index + 1}`,
  }));

  useEffect(() => {
    let stop = false;
    void qrSvg("preview-frame").then((next) => {
      if (!stop) setSvg(next);
    });
    return () => {
      stop = true;
    };
  }, [selected]);

  return (
    <EventShell>
      <main className="pass-fixed" data-buyer-screen={id}>
        <DeskTickets />
        <PassScreen
          heading="h1"
          title={id === "s07m" ? "Accra Sunset Weekend" : EVENT}
          tickets={tickets}
          selected={Math.min(selected, tickets.length - 1)}
          onSelect={setSelected}
          svg={svg}
          seconds={many ? 21 : 18}
          backupCode={null}
          onShowBackup={() => undefined}
          googleWalletUrl={id === "s07m" || many ? null : "#"}
          walletLabel={id === "s07m" || many ? null : id === "s07a" ? google : apple}
          venue=""
          whenLabel={WHEN_LONG}
          tierName={id === "s07m" ? "Weekend pass" : many ? "General" : "General · Gate A"}
          dayLabel={id === "s07m" ? "Sat 19 Dec · day 2 of 3" : ""}
          asideLabel={many ? "" : "Gates open"}
          asideValue={many ? "" : "3:30 PM"}
          footerNote={id === "s07m" ? "Passes for more than one day have no Wallet backup. Show this live ticket each day." : ""}
          showTransfer
          offlineReady
        />
      </main>
    </EventShell>
  );
}

function DeskTickets() {
  return (
    <div className="desk-tickets">
      <p className="desk-h">My tickets</p>
      <div className="tk-tabs" role="tablist" aria-label="Tickets">
        <button type="button" role="tab" aria-selected="true">
          Upcoming · 2
        </button>
        <button type="button" role="tab" aria-selected="false">
          Past
        </button>
      </div>
      <article className="desk-tk desk-tk-on">
        <span className="cf-thumb" aria-hidden="true">
          <span className="cf-thumb-a" />
          <span className="cf-thumb-b" />
        </span>
        <span>
          <span className="desk-when">Sat 19 Dec · 4 PM</span>
          <span className="cf-card-title">{EVENT}</span>
          <span className="cf-card-meta">Skybar 25, Cantonments</span>
          <span className="desk-badge">2 × General Admission</span>
          <span className="desk-ready">Ready offline on this device</span>
        </span>
      </article>
      <article className="desk-tk">
        <span className="cf-thumb" aria-hidden="true">
          <span className="cf-thumb-a" />
          <span className="cf-thumb-b" />
        </span>
        <span>
          <span className="desk-when">Sun 20 Dec · 6 PM</span>
          <span className="cf-card-title">Carols by Candlelight</span>
          <span className="cf-card-meta">Ridge Church</span>
          <span className="desk-badge desk-badge-free">1 × Free</span>
          <span className="cf-card-meta">Open once online to save for offline</span>
        </span>
      </article>
      <p className="desk-miss">
        <b>Missing a ticket?</b> Bought as a guest with another email or phone? Link it here.
      </p>
    </div>
  );
}

function CrewRows() {
  const rows = [
    ["1", "Ama Mensah (you)", "phone"],
    ["2", "Kofi Darko", "Sent · claimed"],
    ["3", "Esi Owusu", "Sent · not claimed yet"],
    ["4", "Ticket 4", "Not sent"],
  ] as const;
  return (
    <>
      <div className="tk-row">
        <span className="cf-thumb" aria-hidden="true">
          <span className="cf-thumb-a" />
          <span className="cf-thumb-b" />
        </span>
        <span>
          <span className="cf-card-title">{EVENT}</span>
          <span className="cf-card-meta">Crew of 4 · {WHEN}</span>
        </span>
      </div>
      <p className="tk-copy">Each person gets their own QR. Send tickets now so nobody waits at the gate.</p>
      <ul className="mt2-list">
        {rows.map(([n, name, state]) => (
          <li key={n}>
            <span className="mt2-n">{n}</span>
            <span>
              <p className="n">{name}</p>
              <p className="v">
                {state === "phone" ? (
                  <>
                    <span className="cf-saved-phone">On this phone</span>
                    <span className="cf-saved-device">On this device</span>
                  </>
                ) : (
                  state
                )}
              </p>
            </span>
            {n === "3" ? (
              <button type="button" className="cf-btn cf-btn-link cf-btn-sm">
                Resend
              </button>
            ) : null}
            {n === "4" ? (
              <button type="button" className="cf-btn cf-btn-secondary cf-btn-sm">
                Send
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="tk-note">
        Sending closes 1 hour before the event. Unsent tickets stay on <span className="cf-saved-phone">your phone</span>
        <span className="cf-saved-device">this device</span>.
      </p>
    </>
  );
}

function CrewPreview() {
  return (
    <EventShell>
      <main className="tk-page" data-buyer-screen="mt2">
        <div className="mt2-phone">
          <div className="tk-bar">
            <span className="pass-top-gap" />
            <p>Crew of 4 · 4 tickets</p>
            <span className="pass-top-gap" />
          </div>
          <div className="tk-body">
            <CrewRows />
          </div>
        </div>
        <div className="mt2-desk">
          <p className="desk-h">My tickets</p>
          <div className="mt2-grid">
            <DeskTickets />
            <div className="mt2-panel">
              <div className="tk-bar">
                <button type="button" aria-label="Back" onClick={() => history.back()}>
                  <BackIcon />
                </button>
                <p>Crew of 4 · 4 tickets</p>
                <span className="pass-top-gap" />
              </div>
              <CrewRows />
            </div>
          </div>
        </div>
      </main>
    </EventShell>
  );
}

function TicketPreview({ id }: { id: "tk1" | "tk2" | "tk3" | "tk4" | "tk5" | "tk6" | "tk7" | "pass-missing" | "pass-error" }) {
  const card = { title: EVENT, meta: `General · ${WHEN}` };
  if (id === "tk5") {
    return (
      <TicketStateView
        screen="tk5"
        bar="My tickets"
        cards={[
          { title: EVENT, meta: `General · ${WHEN}`, poster: "ember" },
          { title: "Kasa Collective Live", meta: "Sent to Kofi · no longer yours", dimmed: true, poster: "gold" },
          { title: "Comedy Night Osu", meta: "Refunded · event cancelled", dimmed: true, poster: "forest" },
        ]}
        note={
          <>
            Tickets are saved on <span className="cf-saved-phone">this phone</span>
            <span className="cf-saved-device">this device</span>. Open each one once with signal so it works offline at the gate.
          </>
        }
        tabs={
          <div className="tk-tabs" role="tablist" aria-label="Tickets">
            <button type="button" role="tab" aria-selected="true">
              Upcoming · 3
            </button>
            <button type="button" role="tab" aria-selected="false">
              Past · 2
            </button>
          </div>
        }
      />
    );
  }
  if (id === "tk1") {
    return (
      <TicketStateView
        screen="tk1"
        cards={[card]}
        badge="Sending closed"
        headline="You can't send this ticket now"
        body="Sending closes 1 hour before the event starts. Your QR still works for you."
        primary={{ label: "Show my QR", href: "/preview/g1/s07" }}
      />
    );
  }
  if (id === "tk2") {
    return (
      <TicketStateView
        screen="tk2"
        cards={[{ ...card, dimmed: true }]}
        badge="Sent to Kofi"
        headline="This ticket is now Kofi's"
        body="You sent it on Fri 11 Dec. It no longer works on this phone."
        primary={{ label: "Find events", href: "/search" }}
      />
    );
  }
  if (id === "tk3") {
    return (
      <TicketStateView
        screen="tk3"
        cards={[{ ...card, dimmed: true }]}
        badge="Refunded"
        tone="red"
        headline="Event cancelled · GH¢ 250.00 refunded"
        body="Ticket price back to MTN MoMo •• 5512 on Mon 14 Dec. Fees are non-refundable."
        primary={{ label: "See receipt" }}
        secondary={{ label: "Find events", href: "/search" }}
      />
    );
  }
  if (id === "tk4") {
    return (
      <TicketStateView
        screen="tk4"
        cards={[{ ...card, dimmed: true }]}
        badge="Ended"
        headline="Hope you enjoyed it"
        body="Accra Sunset Sessions ended on Sun 20 Dec. Kept under Past tickets."
        primary={{ label: "Rate this event" }}
        secondary={{ label: "Find events", href: "/search" }}
      />
    );
  }
  if (id === "tk6") {
    return (
      <TicketStateView
        screen="tk6"
        cards={[card]}
        badge="Needs signal once"
        tone="gold"
        headline="Open this ticket once with signal"
        body="This ticket hasn't been saved to this phone yet. Connect to data or Wi-Fi for a few seconds and it will work offline after that."
        primary={{ label: "Try again" }}
        secondary={{ label: "Show backup code" }}
      />
    );
  }
  if (id === "tk7") {
    return (
      <TicketStateView
        screen="tk7"
        cards={[{ title: "Kasa Collective Live", meta: "General · Sat 19 Dec · cancelled", dimmed: true }]}
        badge="Refund in progress"
        tone="gold"
        headline="Event cancelled · GH¢ 250.00 on its way"
        body="Kasa Collective cancelled this event. Your ticket price, GH¢ 250.00, goes back to MTN MoMo •• 0142 once My Ticket finishes a check. It will go back within 14 working days after your refund is approved. We'll email and WhatsApp you when it's sent. Fees are non-refundable."
        primary={{ label: "See receipt" }}
        secondary={{ label: "Find events", href: "/search" }}
      />
    );
  }
  if (id === "pass-missing") {
    return (
      <TicketStateView
        screen="pass-missing"
        cards={[{ title: "Ticket", meta: "Check the link from your email or WhatsApp" }]}
        badge="Not found"
        headline="We could not find that ticket"
        body="Check the link from your email or WhatsApp."
        primary={{ label: "Find my tickets", href: "/find" }}
      />
    );
  }
  return (
    <TicketStateView
      screen="pass-error"
      cards={[{ title: "Ticket", meta: "Try again in a moment" }]}
      badge="Couldn't open"
      headline="We could not open the ticket"
      body="Check the link and try again in a moment."
      primary={{ label: "Try again" }}
    />
  );
}
