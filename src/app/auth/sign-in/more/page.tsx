import Link from "next/link";

export default function MoreSignInOptionsPage() {
  return (
    <main className="ds-page" style={{ paddingTop: 24 }}>
      <h1 style={{ fontFamily: "var(--display)", fontSize: 24 }}>More options</h1>
      <p className="muted">WhatsApp codes and passkeys are not available yet. Nothing is sent or saved from these screens.</p>
      <ul style={{ lineHeight: 2, marginTop: 16 }}>
        <li>
          <Link href="/auth/sign-in/whatsapp">WhatsApp code</Link> — nothing is sent
        </li>
        <li>
          <Link href="/auth/passkey">Passkey</Link> — nothing is added
        </li>
        <li>Password sign-in — coming in Slice 1</li>
      </ul>
      <Link href="/auth/sign-in" className="link">
        Back
      </Link>
    </main>
  );
}