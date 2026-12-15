"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { formatGhanaPhone, formatNationalPhone, ghanaMobile, profileGreeting } from "@/lib/auth/profile";
import { saveBuyerProfile } from "@/lib/auth/save-profile";

import { PasskeyScreen, ProfileScreen, VerifyScreen, WhatsAppCodeScreen } from "./screens";

const EMPTY = ["", "", "", "", "", ""];

function nationalFrom(phone: string): string {
  return formatNationalPhone(phone);
}

export function WhatsAppSignInLive({ initialPhone = "" }: { initialPhone?: string }) {
  const router = useRouter();
  const [national, setNational] = useState(nationalFrom(initialPhone));
  const [changing, setChanging] = useState(nationalFrom(initialPhone).length === 0);
  const [digits, setDigits] = useState(EMPTY);
  const [note, setNote] = useState<string | undefined>();
  const saved = ghanaMobile(national);
  const label = saved ? formatGhanaPhone(saved) : "";

  function onDigits(next: string[]) {
    setDigits(next);
    if (next.every((digit) => digit.length === 1)) {
      setNote("That code can't be checked. WhatsApp codes aren't sent yet, so nothing was accepted.");
    }
  }

  return (
    <WhatsAppCodeScreen
      phoneLabel={label}
      digits={digits}
      onDigits={onDigits}
      changing={changing}
      national={national}
      onNational={(value) => {
        setNational(value);
        if (ghanaMobile(value)) setChanging(false);
      }}
      onChangeNumber={() => setChanging(true)}
      note={note}
      onBack={() => router.push("/auth/sign-in")}
    />
  );
}

export function ProfileLive({
  initialName,
  email,
  provider,
  initialPhone,
  forceError,
}: {
  initialName: string;
  email: string;
  provider: "google" | "email" | "none";
  initialPhone: string;
  forceError: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [national, setNational] = useState(nationalFrom(initialPhone));
  const [city, setCity] = useState("Accra");
  const [reminders, setReminders] = useState(!forceError && initialName.length > 0);
  const [error, setError] = useState(forceError);
  const [note, setNote] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const greeting = useMemo(() => profileGreeting(name), [name]);
  const signedLine =
    provider === "none"
      ? "Sign in to save your name and phone."
      : `Signed in with ${provider === "google" ? "Google" : "email"}${email ? ` · ${email}` : ""}`;

  async function onSubmit() {
    if (busy) return;
    const phone = ghanaMobile(national);
    if (!phone) {
      setError(true);
      setNote(undefined);
      return;
    }
    if (name.trim().length < 2) {
      setError(false);
      setNote("Enter your full name.");
      return;
    }
    setError(false);
    setBusy(true);
    const saved = await saveBuyerProfile({ displayName: name, phone: national });
    setBusy(false);
    if (!saved.ok) {
      const message =
        saved.error === "signed_out"
          ? "Sign in first. Your name and phone were not saved."
          : saved.error === "unconfigured"
            ? "Sign-in isn't configured in this environment, so nothing was saved."
            : saved.error === "phone"
              ? "Enter a Ghana mobile number, for example 24 412 3456."
              : saved.error === "name"
                ? "Enter your full name."
                : "Your name and phone could not be saved. Nothing was changed.";
      setNote(message);
      if (saved.error === "phone" || saved.error === "name") setError(saved.error === "phone");
      return;
    }
    router.push(`/auth/profile/verify?phone=${encodeURIComponent(saved.phone)}`);
  }

  return (
    <ProfileScreen
      error={error}
      greeting={error ? "Almost there" : greeting}
      signedLine={signedLine}
      name={name}
      onName={setName}
      national={national}
      onNational={(value) => {
        setNational(value);
        if (ghanaMobile(value)) setError(false);
      }}
      city={city}
      onCity={setCity}
      reminders={reminders && !error}
      onReminders={setReminders}
      note={note}
      onSubmit={() => void onSubmit()}
      onBack={() => router.push("/auth/sign-in")}
    />
  );
}

export function VerifyLive({
  phone,
  wrong,
  signedName,
}: {
  phone: string;
  wrong: boolean;
  signedName: string;
}) {
  const router = useRouter();
  const [digits, setDigits] = useState(wrong ? ["4", "8", "2", "9", "1", "3"] : EMPTY);
  const [showWrong, setShowWrong] = useState(wrong);
  const [note, setNote] = useState<string | undefined>(
    wrong ? undefined : "Nothing was sent. A WhatsApp code can't be checked until that service exists.",
  );
  const label = phone ? formatGhanaPhone(phone) : "your number";

  return (
    <VerifyScreen
      wrong={showWrong}
      signedName={signedName}
      phoneLabel={label}
      digits={digits}
      onDigits={(next) => {
        setDigits(next);
        if (next.join("").length === 6) {
          setShowWrong(true);
          setNote("That code can't be checked. Nothing was verified, and no account step was finished by a code.");
        }
      }}
      onChangeNumber={() => router.push("/auth/profile")}
      onResend={() => setNote("A new code can't be sent. WhatsApp codes aren't available yet.")}
      note={note}
      onSubmit={() => {
        setShowWrong(true);
        setNote("We can't verify a WhatsApp code yet. Your number was not marked as checked.");
      }}
      onBack={() => router.push("/auth/profile")}
    />
  );
}

export function PasskeyLive() {
  const router = useRouter();
  const [note, setNote] = useState<string | undefined>();

  return (
    <PasskeyScreen
      note={note}
      onAdd={() => setNote("Passkeys aren't available yet. Nothing was added on this device.")}
      onDismiss={() => router.push("/")}
    />
  );
}
