"use client";

import { useRef, useState } from "react";

import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";

export default function DesignSystemPage() {
  const [sheetOpen, setSheetOpen] = useState(false);
  const openBtnRef = useRef<HTMLButtonElement>(null);

  return (
    <main className="ds-page">
      <h1>Design system</h1>
      <p className="muted">Luma tokens and shared primitives. Staging and local only.</p>

      <section className="ds-section" aria-labelledby="buttons-heading">
        <h2 id="buttons-heading">Buttons</h2>
        <div className="sc-stack sc-narrow">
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
          <div className="ds-tier-copy">
            <div className="ds-tier-name">General</div>
            <div className="muted">Prices include all fees</div>
          </div>
          <span className="price">GH¢&nbsp;250.00</span>
        </div>
        <div className="tier sold-out">
          <div className="ds-tier-copy">
            <div className="ds-tier-name">VIP</div>
            <div className="ds-sold-out-meta">Sold out</div>
          </div>
          <span className="price">GH¢&nbsp;500.00</span>
        </div>
      </section>

      <section className="ds-section" aria-labelledby="field-heading">
        <h2 id="field-heading">Field</h2>
        <label className="field focused">
          <span className="ds-placeholder">you@email.com</span>
        </label>
        <div role="alert" className="field-error">
          Check this field
        </div>
      </section>

      <section className="ds-section" aria-labelledby="sheet-heading">
        <h2 id="sheet-heading">Bottom sheet</h2>
        <p className="muted">At 768px and up, product screens use a centred dialog.</p>
        <button ref={openBtnRef} type="button" className="btn btn-secondary" onClick={() => setSheetOpen(true)}>
          Open sheet
        </button>
        <BottomSheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Sheet" openerRef={openBtnRef}>
          <p>Focus stays inside until you close. Swipe-friendly overscroll is contained.</p>
        </BottomSheet>
      </section>

      <section className="ds-section" aria-labelledby="toast-heading">
        <h2 id="toast-heading">Toast</h2>
        <div className="toast" role="status">
          Saved
        </div>
      </section>

      <section className="ds-section gate" aria-labelledby="scanner-heading">
        <h2 id="scanner-heading">Scanner colours (reference)</h2>
        <div className="ds-scan-row">
          {[
            ["valid", "var(--scan-valid)"],
            ["invalid", "var(--scan-invalid)"],
            ["warn", "var(--scan-warn)"],
            ["scan", "var(--scan-bg)"],
          ].map(([label, bg]) => (
            <span key={label} className="ds-scan-chip" style={{ background: bg }}>
              {label}
            </span>
          ))}
        </div>
      </section>
    </main>
  );
}
