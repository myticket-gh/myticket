"use client";

import { useRef, useState } from "react";

import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";

export default function DesignSystemPage() {
  const [sheetOpen, setSheetOpen] = useState(false);
  const openBtnRef = useRef<HTMLButtonElement>(null);

  return (
    <main className="ds-page">
      <h1 style={{ fontFamily: "var(--display)", fontSize: 28, marginBottom: 8 }}>Design system</h1>
      <p className="muted" style={{ marginBottom: 24 }}>
        Slice 0 tokens and core components (staging / local only).
      </p>

      <section className="ds-section" aria-labelledby="buttons-heading">
        <h2 id="buttons-heading">Buttons</h2>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="quiet">Quiet</Button>
          <Button variant="primary" busy>
            Busy
          </Button>
          <Button variant="primary" disabled>
            Disabled
          </Button>
          <button type="button" className="gbtn">
            Continue with Google
          </button>
        </div>
      </section>

      <section className="ds-section" aria-labelledby="tier-heading">
        <h2 id="tier-heading">Tier row</h2>
        <div className="tier selected">
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700 }}>General</div>
            <div className="muted" style={{ fontSize: 13 }}>
              Prices include all fees
            </div>
          </div>
          <span className="price">GH¢&nbsp;250.00</span>
        </div>
        <div className="tier sold-out" style={{ marginTop: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700 }}>VIP</div>
            <div className="muted" style={{ fontSize: 13 }}>
              Sold out
            </div>
          </div>
          <span className="price">GH¢&nbsp;500.00</span>
        </div>
      </section>

      <section className="ds-section" aria-labelledby="field-heading">
        <h2 id="field-heading">Field</h2>
        <label className="field focused" style={{ display: "block" }}>
          <span style={{ color: "var(--ph)" }}>you@example.com</span>
        </label>
        <div role="alert" className="field-error">
          Example error message
        </div>
      </section>

      <section className="ds-section" aria-labelledby="sheet-heading">
        <h2 id="sheet-heading">Bottom sheet</h2>
        <p className="muted" style={{ fontSize: 14, marginBottom: 12 }}>
          At 768px and up, product screens use a centred dialog (note for Slice 1+).
        </p>
        <button ref={openBtnRef} type="button" className="btn btn-secondary" onClick={() => setSheetOpen(true)}>
          Open sheet
        </button>
        <BottomSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          title="Example sheet"
          openerRef={openBtnRef}
        >
          <p>Focus stays inside until you close. Swipe-friendly overscroll is contained.</p>
        </BottomSheet>
      </section>

      <section className="ds-section" aria-labelledby="toast-heading">
        <h2 id="toast-heading">Toast</h2>
        <div className="toast" role="status">
          Saved — Example only
        </div>
      </section>

      <section className="ds-section" aria-labelledby="scanner-heading">
        <h2 id="scanner-heading">Scanner colours (reference)</h2>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {[
            ["valid", "var(--valid)"],
            ["invalid", "var(--invalid)"],
            ["warn", "var(--warn)"],
            ["black", "var(--black)"],
          ].map(([label, bg]) => (
            <span
              key={label}
              style={{
                background: bg,
                color: label === "black" ? "#fff" : "#16120E",
                padding: "8px 12px",
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {label}
            </span>
          ))}
        </div>
      </section>
    </main>
  );
}