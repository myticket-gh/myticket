import Link from "next/link";

export default function HomePage() {
  return (
    <main className="ds-page" style={{ paddingTop: "2rem" }}>
      <h1 style={{ fontFamily: "var(--display)", fontSize: "2rem" }}>My Ticket</h1>
      <p className="muted">Slice 0 foundations — safe, empty, well-mapped.</p>
      <ul style={{ lineHeight: 2 }}>
        <li>
          <Link href="/design-system">Design system</Link>
        </li>
        <li>
          <Link href="/auth/sign-in">Sign in</Link>
        </li>
      </ul>
    </main>
  );
}