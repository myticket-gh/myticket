"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { getUserMessage } from "@/lib/errors/catalog";
import { readReturnTo } from "@/lib/auth/return-to";
import { createClient } from "@/lib/supabase/client";

export function SignInClient() {
  const params = useSearchParams();
  const returnTo = readReturnTo(params);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const configured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  async function signInWithGoogle() {
    if (!configured) {
      setMessage("Sign-in is not configured yet. Set Supabase env names in .env.local.");
      return;
    }
    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?returnTo=${encodeURIComponent(returnTo)}`,
      },
    });
    if (error) setMessage(error.message);
    setLoading(false);
  }

  async function sendEmailCode() {
    if (!configured || !email) return;
    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: `${window.location.origin}/tap-to-sign-in`,
      },
    });
    setLoading(false);
    if (error) setMessage(error.message);
    else {
      setSent(true);
      setMessage("Check your email for a 6-digit code or one-click link.");
    }
  }

  async function verifyEmailCode() {
    if (!configured || !email || !code) return;
    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
    setLoading(false);
    if (error) setMessage(getUserMessage("INVALID_CODE"));
    else window.location.href = returnTo;
  }

  async function signOut() {
    if (!configured) return;
    await createClient().auth.signOut();
    window.location.href = "/";
  }

  return (
    <main className="ds-page" style={{ paddingTop: 24 }}>
      <h1 style={{ fontFamily: "var(--display)", fontSize: 26 }}>Sign in</h1>
      <p className="muted">Buyer, organiser, and admin use the same front door (admin allow-list applies).</p>

      <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 24 }}>
        <button type="button" className="gbtn" onClick={signInWithGoogle} disabled={loading}>
          Continue with Google
        </button>
        <label
          className="field"
          style={{ flexDirection: "column", alignItems: "stretch", gap: 8, height: "auto", padding: 12 }}
        >
          <span className="label">Email</span>
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={{
              border: 0,
              fontSize: 16,
              width: "100%",
              background: "transparent",
              color: "var(--ink)",
            }}
          />
        </label>
        {!sent ? (
          <Button variant="secondary" onClick={sendEmailCode} busy={loading}>
            Email me a code
          </Button>
        ) : (
          <>
            <label
              className="field"
              style={{ flexDirection: "column", gap: 8, height: "auto", padding: 12 }}
            >
              <span className="label">6-digit code</span>
              <input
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
            <Button variant="primary" onClick={verifyEmailCode} busy={loading}>
              Continue
            </Button>
          </>
        )}
        <Link
          href="/auth/sign-in/whatsapp"
          className="link"
          style={{ textAlign: "center", display: "block", padding: 12 }}
        >
          Use WhatsApp instead
        </Link>
        <Link
          href="/auth/sign-in/more"
          className="link"
          style={{ textAlign: "center", display: "block", padding: 12 }}
        >
          More options
        </Link>
        <button type="button" className="btn btn-quiet" onClick={signOut}>
          Sign out
        </button>
      </div>

      {message ? (
        <p role="status" style={{ marginTop: 16, fontSize: 15 }}>
          {message}
        </p>
      ) : null}
    </main>
  );
}