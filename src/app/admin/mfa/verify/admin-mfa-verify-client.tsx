"use client";

import { useCallback, useEffect, useState } from "react";

import { AdminOpsShell } from "@/components/admin/AdminOpsShell";
import { getUserMessage } from "@/lib/errors/catalog";
import { createClient } from "@/lib/supabase/client";

export function AdminMfaVerifyClient() {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState("");
  const [backup, setBackup] = useState(false);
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
    const params = new URLSearchParams(window.location.search);
    if (params.get("backup") === "1") setBackup(true);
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

  const digits = code.padEnd(6, " ").slice(0, 6).split("");

  if (!backup) {
    return (
      <AdminOpsShell screen="mfa-passkey" preview={false} url="admin.myticket.gh/sign-in">
        <section className="ao-mfa">
          <span className="ao-badge">INTERNAL · OWNER ONLY</span>
          <h1>Confirm it&apos;s you</h1>
          <p>Signed in with Google as the owner account. One more step.</p>
          <div className="ao-key" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="28" height="28">
              <circle cx="8" cy="12" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
              <path d="M11 12h9.2M17.2 12v3.2M20.2 12v2.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </div>
          <button className="ao-btn" type="button" onClick={() => setBackup(true)}>
            Use passkey or security key
          </button>
          <p>Uses this device&apos;s fingerprint, face or PIN, your phone, or a USB or NFC security key.</p>
          <button className="ao-textlink" type="button" onClick={() => setBackup(true)}>
            Use authenticator app instead
          </button>
          <button className="ao-textlink" type="button" onClick={() => setBackup(true)}>
            Use a recovery code
          </button>
          <p>Email and WhatsApp codes never work for admin.</p>
          {loadError ? (
            <p role="alert">{loadError}</p>
          ) : null}
        </section>
      </AdminOpsShell>
    );
  }

  return (
    <AdminOpsShell screen="mfa-backup" preview={false} url="admin.myticket.gh/sign-in">
      <section className="ao-mfa">
        <span className="ao-badge">INTERNAL · OWNER ONLY</span>
        <h1>Use your backup</h1>
        <p className="ao-lead">Enter the 6-digit code from your authenticator app.</p>
        {loadError ? (
          <p role="alert">{loadError}</p>
        ) : (
          <>
            <label className="ao-field" htmlFor="admin-totp">
              6-digit code
            </label>
            <div className="ao-otp">
              {digits.map((digit, index) => (
                <span key={index}>{digit.trim()}</span>
              ))}
            </div>
            <input
              id="admin-totp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              disabled={!factorId}
              style={{
                width: "min(100%, 420px)",
                minHeight: 44,
                fontSize: 16,
                marginTop: 8,
              }}
            />
            <div className="ao-or">or</div>
            <div className="ao-field">
              <label htmlFor="admin-recovery">Recovery code</label>
              <input
                id="admin-recovery"
                value={recovery}
                onChange={(e) => setRecovery(e.target.value)}
                autoComplete="off"
              />
              <p className="ao-muted">One of the 10 codes you printed. Each works once.</p>
            </div>
            <button className="ao-btn" type="button" onClick={submitCode} disabled={!factorId || busy} style={{ marginTop: 16 }}>
              Confirm
            </button>
            <button className="ao-textlink" type="button" onClick={() => setBackup(false)}>
              Back to passkey
            </button>
          </>
        )}
        {status ? (
          <p role="status">{status}</p>
        ) : null}
      </section>
    </AdminOpsShell>
  );
}
