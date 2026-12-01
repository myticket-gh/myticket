import { ImageResponse } from "next/og";

import { loadPublicEvent } from "@/lib/events/load";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Satori cannot read CSS variables, and it rejects the Syne woff2 file.
 * These hex values are the light Paper, Ink, Gold, and Ember Deep tokens.
 * The card stays on Paper so it stays readable in light and dark chats.
 * Ember Deep is a bar, never text on top of it.
 */
const PAPER = "#F7F2EA";
const INK = "#16120E";
const GOLD = "#F0B323";
const ON_GOLD = "#16120E";
const EMBER_DEEP = "#B93A19";

export default async function ShareCard({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await loadPublicEvent(slug);
  const title = !event || event.privateLocked ? "My Ticket" : event.title;
  const venue = event && !event.privateLocked ? event.venue : "";
  const example = Boolean(event?.isExample);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: PAPER,
          color: INK,
          padding: 72,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <div style={{ fontSize: 28, letterSpacing: 2 }}>MY TICKET</div>
          {example ? (
            <div style={{ display: "flex", background: GOLD, color: ON_GOLD, fontSize: 24, padding: "8px 16px" }}>
              EXAMPLE
            </div>
          ) : null}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ width: 160, height: 14, background: EMBER_DEEP }} />
          <div style={{ fontSize: 76, lineHeight: 1, letterSpacing: -2 }}>{title}</div>
          <div style={{ fontSize: 32 }}>{venue}</div>
        </div>
      </div>
    ),
    size,
  );
}
