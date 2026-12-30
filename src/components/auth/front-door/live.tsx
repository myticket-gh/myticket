"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { channelForContact, formatWait } from "@/lib/auth/front-door";
import { getUserMessage } from "@/lib/errors/catalog";
import { readReturnTo } from "@/lib/auth/return-to";
import { createClient } from "@/lib/supabase/client";

import {
  EmailCodeScreen,
  FindCodeScreen,
  FindContactScreen,
  FindExpiredScreen,
  FindSameAnswerScreen,
  FindTicketsScreen,
  MoreOptionsScreen,
  SignInSheet,
  TapLinkScreen,
  WrongCodeScreen,
} from "./screens";

const EMPTY = ["", "", "", "", "", ""];

function configured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) && Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

export function SignInLive({ returnTo = "/" }: { returnTo?: string }) {
  const router = useRouter();
  const safeReturnTo = readReturnTo({ returnTo });
  const [email, setEmail] = useState("");
  const [digits, setDigits] = useState(EMPTY);
  const [sent, setSent] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [triesLeft, setTriesLeft] = useState(3);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  async function signInWithGoogle() {
    if (!configured()) {
      setMessage("Sign-in is not configured yet. Set Supabase env names in .env.local.");
      return;
    }
    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?returnTo=${encodeURIComponent(safeReturnTo)}`,
      },
    });
    if (error) setMessage(error.message);
    setLoading(false);
  }

  async function sendEmailCode() {
    if (!configured() || !email) return;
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
      setWrong(false);
      setDigits(EMPTY);
      setWait(60);
      setMessage(null);
    }
  }

  async function verifyEmailCode(next = digits) {
    const code = next.join("");
    if (!configured() || !email || code.length !== 6) return;
    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
    setLoading(false);
    if (error) {
      const left = Math.max(0, triesLeft - 1);
      setTriesLeft(left);
      setWrong(true);
      setMessage(getUserMessage("INVALID_CODE"));
    } else window.location.href = safeReturnTo;
  }

  if (!sent) {
    return (
      <SignInSheet
        standalone
        email={email}
        onEmail={setEmail}
        onGoogle={() => void signInWithGoogle()}
        onSend={() => void sendEmailCode()}
        busy={loading}
        note={message ?? undefined}
        onClose={() => router.push("/")}
      />
    );
  }

  if (wrong) {
    return (
      <WrongCodeScreen
        email={email}
        digits={digits}
        triesLeft={triesLeft}
        onDigits={(next) => {
          setDigits(next);
          if (next.join("").length === 6) void verifyEmailCode(next);
        }}
        onResend={() => void sendEmailCode()}
        onChange={() => {
          setSent(false);
          setWrong(false);
          setDigits(EMPTY);
        }}
        onBack={() => {
          setSent(false);
          setWrong(false);
        }}
      />
    );
  }

  return (
    <EmailCodeScreen
      email={email}
      digits={digits}
      waitLabel={formatWait(wait || 42)}
      onDigits={(next) => {
        setDigits(next);
        if (next.join("").length === 6) void verifyEmailCode(next);
      }}
      onChange={() => {
        setSent(false);
        setDigits(EMPTY);
      }}
      onBack={() => setSent(false)}
      note={message ?? undefined}
    />
  );
}

export function MoreOptionsLive() {
  const router = useRouter();
  const params = useSearchParams();
  const returnTo = readReturnTo(params);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [note, setNote] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);

  async function onSubmit() {
    if (busy) return;
    if (submitting.current) return;
    if (!configured()) {
      setNote("Sign-in is not configured yet. Set Supabase env names in .env.local.");
      return;
    }
    if (!email || !password) return;
    submitting.current = true;
    setBusy(true);
    let error: { message: string } | null = null;
    try {
      const supabase = createClient();
      ({ error } = await supabase.auth.signInWithPassword({ email, password }));
    } catch {
      error = { message: "Couldn't sign in. Check your connection and try again." };
    } finally {
      submitting.current = false;
      setBusy(false);
    }
    if (error) setNote(error.message);
    else window.location.href = returnTo;
  }

  return (
    <MoreOptionsScreen
      email={email}
      password={password}
      showPassword={showPassword}
      onEmail={setEmail}
      onPassword={setPassword}
      onTogglePassword={() => setShowPassword((value) => !value)}
      onSubmit={() => void onSubmit()}
      onPasskey={() => setNote("Passkeys aren't available yet. Nothing was added on this device.")}
      onBack={() => router.push("/auth/sign-in")}
      note={note}
      busy={busy}
    />
  );
}

export function TapLinkLive() {
  const router = useRouter();

  function continueHere() {
    const next = `/auth/callback${window.location.search}${window.location.hash}`;
    window.location.href = next;
  }

  return (
    <TapLinkScreen
      onContinue={continueHere}
      onCancel={() => router.push("/")}
      onBack={() => router.push("/auth/sign-in")}
    />
  );
}

type FoundTicket = { title: string; meta: string; tone: "ember" | "forest"; href: string };

export function FindLive() {
  const router = useRouter();
  const [contact, setContact] = useState("");
  const [digits, setDigits] = useState(EMPTY);
  const [step, setStep] = useState<"contact" | "code" | "found" | "same" | "expired">("contact");
  const [message, setMessage] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [sentAt, setSentAt] = useState(0);
  const [tickets, setTickets] = useState<FoundTicket[]>([]);
  const channel = useMemo(() => channelForContact(contact), [contact]);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  async function sendCode() {
    setBusy(true);
    const response = await fetch("/api/tickets/find", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contact, channel }),
    });
    const body = (await response.json()) as { message?: string };
    setBusy(false);
    if (!response.ok) {
      setMessage(body.message ?? "Check the email or phone and try again.");
      return;
    }
    setMessage(body.message);
    setDigits(EMPTY);
    setWait(60);
    setSentAt(Date.now());
    setStep("code");
  }

  async function verify() {
    if (sentAt && Date.now() - sentAt > 10 * 60 * 1000) {
      setStep("expired");
      return;
    }
    setBusy(true);
    const response = await fetch("/api/tickets/find", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contact, channel, code: digits.join("") }),
    });
    const body = (await response.json()) as { message?: string; links?: string[] };
    setBusy(false);
    if (Array.isArray(body.links) && body.links.length > 0) {
      setTickets(
        body.links.map((href, index) => ({
          href,
          title: `Ticket ${index + 1}`,
          meta: "Open to view",
          tone: index % 2 === 0 ? "ember" : "forest",
        })),
      );
      setStep("found");
      return;
    }
    setMessage(body.message ?? "That code is not valid.");
  }

  if (step === "same") {
    return <FindSameAnswerScreen onRetry={() => setStep("contact")} onBack={() => setStep("contact")} />;
  }

  if (step === "expired") {
    return (
      <FindExpiredScreen
        email={contact}
        digits={digits}
        onDigits={setDigits}
        onResend={() => void sendCode()}
        onChange={() => setStep("contact")}
        onBack={() => setStep("code")}
      />
    );
  }

  if (step === "found") {
    return (
      <FindTicketsScreen
        email={contact}
        tickets={tickets}
        onOpen={() => {
          const href = tickets[0]?.href;
          if (href) window.location.href = href;
        }}
        onSave={() => router.push("/auth/sign-in")}
        onBack={() => setStep("code")}
      />
    );
  }

  if (step === "code") {
    return (
      <FindCodeScreen
        email={contact}
        digits={digits}
        waitLabel={formatWait(wait || 42)}
        busy={busy}
        onDigits={(next) => {
          setDigits(next);
          if (next.join("").length === 6) {
            setDigits(next);
          }
        }}
        onVerify={() => void verify()}
        onChange={() => setStep("contact")}
        onBack={() => setStep("contact")}
      />
    );
  }

  return (
    <FindContactScreen
      contact={contact}
      onContact={setContact}
      onSend={() => void sendCode()}
      onBack={() => router.push("/")}
      busy={busy}
      note={message}
    />
  );
}
