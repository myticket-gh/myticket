import Link from "next/link";

export default function MissingEvent() {
  return (
    <main className="screen">
      <h1>We cannot find that event</h1>
      <p>Check the link, or ask the host to send it again.</p>
      <p>
        <Link href="/e/example-highlife">See an example event</Link>
      </p>
    </main>
  );
}
