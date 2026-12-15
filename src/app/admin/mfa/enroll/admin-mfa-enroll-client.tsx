"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/Button";
import { getUserMessage } from "@/lib/errors/catalog";
import { createClient } from "@/lib/supabase/client";

type EnrollState =
  | { phase: "loading" }
  | { phase: "qr"; factorId: string; qrCode: string; secret: string }
  | { phase: "error"; message: string };

export function AdminMfaEnrollClient() {
  const [state, setState] = useState<EnrollState>({ phase: "loading" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const startEnroll = useCallback(async () => {
    const supabase = createClient();
    const { data: existing, error: listError } = await supabase.auth.mfa.listFactors();
    if (listError) {
      setState({ phase: "error", message: listError.message });
      return;
    }
    const verified = (existing.totp ?? []).find((f) => f.status === "verified");
    if (verified) {
      window.location.href = "/admin/mfa/verify";
      return;
    }

    const unverified = (existing.totp ?? []).find((f) => f.status !== "verified");
    if (unverified) {
      await supabase.auth.mfa.unenroll({ factorId: unverified.id });
    }

    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "My Ticket admin",
    });
    if (error || !data?.totp) {
      setState({
        phase: "error",
        message: error?.message ?? "Could not start authenticator enrolment.",
      });
      return;
    }
    setState({
      phase: "qr",
      factorId: data.id,
      qrCode: data.totp.qr_code,
      secret: data.totp.secret,
    });
  }, []);

  useEffect(() => {
    startEnroll().catch((err: unknown) => {
      const message = err instanceof Error ? err.message : "Enrolment failed.";
      setState({ phase: "error", message });
    });
  }, [startEnroll]);

  async function confirmCode() {
    if (state.phase !== "qr" || code.length < 6) return;
    setBusy(true);
    setStatus(null);
    const supabase = createClient();
    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
      factorId: state.factorId,
    });
    if (challengeError || !challenge) {
      setStatus(challengeError?.message ?? "Could not start verification.");
      setBusy(false);
      return;
    }
    const { error: verifyError } = await supabase.auth.mfa.verify({
      factorId: state.factorId,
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
        Set up authenticator app
      </h1>
      <p className="muted" style={{ marginTop: 8 }}>
        Scan the QR code with your authenticator app, then enter the 6-digit code. Email and
        WhatsApp codes never work for admin.
      </p>

      {state.phase === "loading" ? (
        <p role="status" className="muted" style={{ marginTop: 24 }}>
          Preparing your QR code…
        </p>
      ) : null}

      {state.phase === "error" ? (
        <p role="alert" style={{ marginTop: 24, color: "var(--ember-deep)" }}>
          {state.message}
        </p>
      ) : null}

      {state.phase === "qr" ? (
        <div style={{ marginTop: 24 }}>
          {/* Supabase serves an SVG data URL; next/image does not help here */}
          {/* eslint-disable-next-line @next/next/no-img-element -- authenticator QR is an SVG data URL; next/image does not render it */}
          <img
            src={state.qrCode}
            alt="QR code to add this admin account to your authenticator app"
            width={200}
            height={200}
            style={{ display: "block", margin: "0 auto", borderRadius: 12 }}
          />
          <p className="t-xs muted" style={{ marginTop: 12, textAlign: "center" }}>
            Manual key:{" "}
            <code style={{ fontFamily: "var(--mono)", wordBreak: "break-all" }}>{state.secret}</code>
          </p>
          <label
            className="field"
            style={{ flexDirection: "column", gap: 8, height: "auto", padding: 12, marginTop: 20 }}
          >
            <span className="label" id="totp-code-label">
              6-digit code from your app
            </span>
            <input
              id="totp-code"
              aria-labelledby="totp-code-label"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              style={{
                border: 0,
                fontSize: 16,
                width: "100%",
                background: "transparent",
                fontFamily: "var(--mono)",
              }}
            />
          </label>
          <Button variant="primary" onClick={confirmCode} busy={busy} style={{ width: "100%" }}>
            Finish setup
          </Button>
        </div>
      ) : null}

      {status ? (
        <p role="status" style={{ marginTop: 16, fontSize: 15 }}>
          {status}
        </p>
      ) : null}
    </main>
  );
}