"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/Button";
import { getUserMessage } from "@/lib/errors/catalog";
import { createClient } from "@/lib/supabase/client";

export function AdminMfaVerifyClient() {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const ensureFactor = useCallback(async () => {
    const supabase = createClient();
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.currentLevel === "aal2") {
      window.location.href = "/admin";
      return;
    }
    const { data: factors, error } = await supabase.auth.mfa.listFactors();
    if (error) {
      setLoadError(error.message);
      return;
    }
    const verified = (factors.totp ?? []).find((f) => f.status === "verified");
    if (!verified) {
      window.location.href = "/admin/mfa/enroll";
      return;
    }
    setFactorId(verified.id);
  }, []);

  useEffect(() => {
    ensureFactor().catch((err: unknown) => {
      setLoadError(err instanceof Error ? err.message : "Could not load MFA.");
    });
  }, [ensureFactor]);

  async function submitCode() {
    if (!factorId || code.length < 6) return;
    setBusy(true);
    setStatus(null);
    const supabase = createClient();
    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
      factorId,
    });
    if (challengeError || !challenge) {
      setStatus(challengeError?.message ?? "Could not start verification.");
      setBusy(false);
      return;
    }
    const { error: verifyError } = await supabase.auth.mfa.verify({
      factorId,
      challengeId: challenge.id,
      code,
    });
    setBusy(false);
    if (verifyError) {
      setStatus(getUserMessage("INVALID_CODE"));
      return;
    }
    window.location.href = "/admin";
  }

  return (
    <main className="ds-page" style={{ paddingTop: 24 }}>
      <p className="t-xs muted" style={{ fontWeight: 700, letterSpacing: "0.06em" }}>
        ADMIN · SECOND STEP
      </p>
      <h1 style={{ fontFamily: "var(--display)", fontSize: 26, marginTop: 8 }}>
        Enter authenticator code
      </h1>
      <p className="muted" style={{ marginTop: 8 }}>
        Open your authenticator app and enter the code for My Ticket admin. Email and WhatsApp codes
        never work here.
      </p>

      {loadError ? (
        <p role="alert" style={{ marginTop: 24, color: "var(--ember-deep)" }}>
          {loadError}
        </p>
      ) : (
        <div style={{ marginTop: 24 }}>
          <label
            className="field"
            style={{ flexDirection: "column", gap: 8, height: "auto", padding: 12 }}
          >
            <span className="label" id="admin-totp-label">
              6-digit code
            </span>
            <input
              id="admin-totp"
              aria-labelledby="admin-totp-label"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              disabled={!factorId}
              style={{
                border: 0,
                fontSize: 16,
                width: "100%",
                background: "transparent",
                fontFamily: "var(--mono)",
              }}
            />
          </label>
          <Button
            variant="primary"
            onClick={submitCode}
            busy={busy}
            disabled={!factorId}
            style={{ width: "100%" }}
          >
            Continue to admin
          </Button>
        </div>
      )}

      {status ? (
        <p role="status" style={{ marginTop: 16, fontSize: 15 }}>
          {status}
        </p>
      ) : null}
    </main>
  );
}