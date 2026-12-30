"use client";

import { useCallback, useEffect, useState } from "react";

import { AdminOpsShell } from "@/components/admin/AdminOpsShell";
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
    <AdminOpsShell screen="mfa-passkey" preview={false} url="admin.myticket.gh/sign-in">
      <section className="ao-mfa">
        <span className="ao-badge">INTERNAL · OWNER ONLY</span>
        <h1>Confirm it&apos;s you</h1>
        <p>Signed in with Google as the owner account. One more step.</p>
        <p>Scan the QR code with your authenticator app, then enter the 6-digit code. Email and WhatsApp codes never work for admin.</p>

        {state.phase === "loading" ? (
          <div role="status" aria-live="polite"><span className="w5d-sr">Preparing your QR code</span><div className="w5d-skel" aria-hidden="true" style={{ minHeight: 180, maxWidth: 220 }} /></div>
        ) : null}

        {state.phase === "error" ? (
          <p role="alert">{state.message}</p>
        ) : null}

        {state.phase === "qr" ? (
          <div>
            {/* Supabase serves an SVG data URL; next/image does not help here */}
            {/* eslint-disable-next-line @next/next/no-img-element -- authenticator QR is an SVG data URL; next/image does not render it */}
            <img
              src={state.qrCode}
              alt="QR code to add this admin account to your authenticator app"
              width={200}
              height={200}
              style={{ display: "block", margin: "16px auto", borderRadius: 12 }}
            />
            <p className="ao-muted">
              Manual key: <code style={{ wordBreak: "break-all" }}>{state.secret}</code>
            </p>
            <label className="ao-field" htmlFor="totp-code">
              6-digit code from your app
              <input
                id="totp-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
            </label>
            <button className="ao-btn" type="button" onClick={confirmCode} disabled={busy} style={{ marginTop: 16 }}>
              Finish setup
            </button>
          </div>
        ) : null}

        {status ? <p role="status">{status}</p> : null}
      </section>
    </AdminOpsShell>
  );
}
