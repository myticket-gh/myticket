"use client";

import { useState } from "react";

import { AlertDialog } from "./AlertDialog";
import { AppearancePicker } from "./AppearancePicker";
import { Badge } from "./Badge";
import { Banner } from "./Banner";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { CheckboxField, RadioGroup, SegmentedControl, Toggle } from "./Choices";
import { GoodToKnowRow, HostRow, LineupRow } from "./DetailRows";
import { EmptyState } from "./EmptyState";
import { Countdown, HoldTimer } from "./HoldTimer";
import { MoneyText } from "./MoneyText";
import { BackControl, FormHelp, PageColumn } from "./PageColumn";
import { PayMethod, type MomoNetwork } from "./PayMethod";
import { PosterSlot } from "./PosterSlot";
import { QuantityStepper } from "./QuantityStepper";
import { RelatedRow, type RelatedEvent } from "./RelatedRow";
import { Skeleton } from "./Skeleton";
import { SummaryCard } from "./SummaryCard";
import { TextButton, TextField, TextLink } from "./TextControl";
import { TicketTier } from "./TicketTier";
import { Toast } from "./Toast";

const RELATED: RelatedEvent[] = [
  { href: "/e/example-highlife", title: "Highlife Night", when: "Sat 8:00 PM", venue: "Pavilion, Accra", pesewas: 25000, poster: "/home/posters/p17.jpg" },
  { href: "/e/example-listening", title: "Free Listening Session", when: "Sun 4:00 PM", venue: "Yard, Accra", pesewas: 0, poster: "/home/posters/p18.jpg" },
  { href: "/search", title: "Accra Jazz Workshop", when: "Fri 6:30 PM", venue: "Osu, Accra", pesewas: 8000 },
  { href: "/search", title: "Harbour Gospel Night", when: "Sat 5:00 PM", venue: "Community Hall, Tema", pesewas: 4000 },
  { href: "/search", title: "Tema Food Market", when: "Sun 11:00 AM", venue: "Community Centre, Tema", pesewas: 0 },
  { href: "/search", title: "Takoradi Drum Circle", when: "Sat 3:00 PM", venue: "Market Square, Takoradi", pesewas: 15000 },
];

export function ComponentsGallery() {
  const [emailReminders, setEmailReminders] = useState(true);
  const [dayBefore, setDayBefore] = useState(false);
  const [when, setWhen] = useState("weekend");
  const [channel, setChannel] = useState("email");
  const [qtyLow, setQtyLow] = useState(1);
  const [qtyMid, setQtyMid] = useState(4);
  const [qtyHigh, setQtyHigh] = useState(10);
  const [tier, setTier] = useState("general");
  const [method, setMethod] = useState<"momo" | "card">("momo");
  const [network, setNetwork] = useState<MomoNetwork>("MTN");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [offer, setOffer] = useState(true);

  return (
    <main className="sc-preview">
      <div className="hm-wrap">
        <h1>Tickets and payment</h1>
        <p>Highlife Night at Pavilion, Accra. Prices include all fees.</p>

        <h2>Actions</h2>
        <div className="sc-stack sc-narrow">
          <Button>Get tickets</Button>
          <Button variant="secondary">Continue with a card</Button>
          <Button variant="quiet">Keep looking</Button>
          <Button size="small">Share</Button>
          <Button variant="danger-quiet">Cancel hold</Button>
          <Button busy>Paying…</Button>
          <Button disabled>Pay</Button>
          <TextLink href="/find">Find my tickets</TextLink>
          <TextButton>Remove coupon</TextButton>
        </div>

        <h2>Your details</h2>
        <PageColumn width={720}>
          <div className="sc-stack">
            <BackControl href="/">Back to events</BackControl>
            <TextField label="Name on ticket" name="name" autoComplete="name" defaultValue="Ama Mensah" />
            <TextField label="Phone" name="phone" autoComplete="tel" inputMode="tel" defaultValue="024" error="Enter a Ghana phone number, like 024 000 0000." />
            <FormHelp />
          </div>
        </PageColumn>

        <h2>Choices</h2>
        <div className="sc-stack">
          <RadioGroup
            legend="How should we send the code?"
            name="code-channel"
            value={channel}
            options={[
              { value: "email", label: "Email" },
              { value: "whatsapp", label: "WhatsApp" },
            ]}
            onChange={setChannel}
          />
          <Toggle label="Remind me the day before" pressed={dayBefore} onChange={setDayBefore} />
          <CheckboxField label="Send the ticket by email" checked={emailReminders} onChange={setEmailReminders} />
          <SegmentedControl
            label="When"
            name="when-choice"
            value={when}
            options={[
              { value: "any", label: "Any day" },
              { value: "today", label: "Today" },
              { value: "weekend", label: "This weekend" },
            ]}
            onChange={setWhen}
          />
        </div>

        <h2>Tickets</h2>
        <div className="sc-stack">
          <QuantityStepper value={qtyLow} onChange={setQtyLow} />
          <QuantityStepper value={qtyMid} onChange={setQtyMid} />
          <QuantityStepper value={qtyHigh} onChange={setQtyHigh} />
          <TicketTier name="General" detail="Standing" pesewas={25000} selected={tier === "general"} onSelect={() => setTier("general")} />
          <TicketTier name="VIP" detail="Seated" pesewas={50000} selected={tier === "vip"} onSelect={() => setTier("vip")} />
          <TicketTier name="Table" detail="Sold out" pesewas={120000} selected={false} soldOut onSelect={() => undefined} />
        </div>

        <h2>Payment</h2>
        <PayMethod method={method} network={network} onMethod={setMethod} onNetwork={setNetwork} />
        <p>
          All in <MoneyText pesewas={25000} /> · Free events stay <MoneyText pesewas={0} />
        </p>

        <h2>Time left</h2>
        <div className="sc-stack">
          <HoldTimer remainingMs={7 * 60_000 + 42_000} />
          <HoldTimer remainingMs={65_000} offerMoreTime={offer} onOfferMoreTime={() => setOffer(false)} />
          <HoldTimer remainingMs={30_000} offerMoreTime={false} />
          <p>
            Countdown <Countdown remainingMs={0} />
          </p>
        </div>

        <h2>Status</h2>
        <div className="sc-chips">
          <Badge tone="featured" />
          <Badge tone="verified" />
          <Badge tone="held" />
          <Badge tone="paused" />
        </div>

        <h2>Notices</h2>
        <div className="sc-stack">
          <Button variant="secondary" onClick={() => setSheetOpen(true)}>
            Open ticket details
          </Button>
          <Button variant="secondary" onClick={() => setAlertOpen(true)}>
            Review cancel hold
          </Button>
          <Toast>Saved to your phone.</Toast>
          <Banner kind="offline">You can still open a ticket saved on this phone.</Banner>
          <Banner kind="warning">Sales for this event are paused.</Banner>
          <Banner kind="info">Prices include all fees.</Banner>
        </div>

        <h2>Loading and empty</h2>
        <Skeleton label="Loading events" />
        <EmptyState line="Nothing in Kumasi this weekend." action={<TextLink href="/">Browse Accra</TextLink>} />

        <h2>Appearance</h2>
        <AppearancePicker />

        <h2>Summary</h2>
        <PageColumn width={1200}>
          <div className="sc-split">
            <div className="sc-stack">
              <PosterSlot src="/home/posters/p17.jpg" alt="Highlife Night at Pavilion, Accra" />
              <PosterSlot alt="" />
              <PageColumn width={960}>
                <LineupRow name="Ama Mensah" role="Vocals" time="8:30 PM" />
                <GoodToKnowRow label="Age" value="18 and over" />
                <GoodToKnowRow label="Doors" value="7:00 PM" />
                <HostRow name="Kasa Collective" detail="Accra" />
              </PageColumn>
            </div>
            <SummaryCard
              title="Highlife Night"
              lines={[
                { label: "General", value: "1" },
                { label: "Pavilion, Accra", value: "Sat" },
              ]}
              totalPesewas={25000}
              action={<Button>Continue</Button>}
            />
          </div>
        </PageColumn>

        <RelatedRow title="More from Kasa Collective" events={RELATED} max={4} note="Not based on what you browse." />
        <RelatedRow title="More like this in Accra" events={RELATED} max={6} note="Not based on what you browse." />
      </div>

      <BottomSheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Ticket details">
        <p>General admission for Highlife Night. Closing this panel keeps the hold.</p>
        <div className="sc-actions">
          <Button onClick={() => setSheetOpen(false)}>Continue</Button>
        </div>
      </BottomSheet>
      <AlertDialog
        open={alertOpen}
        title="Cancel this hold?"
        confirmLabel="Cancel hold"
        cancelLabel="Keep hold"
        danger
        onConfirm={() => setAlertOpen(false)}
        onCancel={() => setAlertOpen(false)}
      >
        <p>The tickets go back on sale. No money has been taken so far.</p>
      </AlertDialog>
    </main>
  );
}
