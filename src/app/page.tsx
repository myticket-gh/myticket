import Link from "next/link";

export default function HomePage() {
  return (
    <main className="ds-page" style={{ paddingTop: "2rem" }}>
      <h1 style={{ fontFamily: "var(--display)", fontSize: "2rem" }}>My Ticket</h1>
      <p className="muted">Buy a ticket, or try an example event. No account needed.</p>
      <ul style={{ lineHeight: 2 }}>
        <li>
          <Link href="/e/example-highlife">Example: Highlife Night</Link>
        </li>
        <li>
          <Link href="/e/example-listening">Example: Free Listening Session</Link>
        </li>
        <li>
          <Link href="/organizer">Organiser</Link>
        </li>
        <li>
          <Link href="/auth/sign-in">Sign in</Link>
        </li>
      </ul>
    </main>
  );
}