import Link from "next/link";

const rows = [
  { name: "Ama Mensah", tier: "General", status: "Refund in progress" },
  { name: "Kojo Mensah", tier: "General", status: "Needs attention" },
];

export default function RefundProgressPage() {
  return (
    <main className="screen">
      <h1>Refund progress</h1>
      <p>Buyer name and ticket type only. Phone numbers and email addresses are not shown here.</p>
      <ul>
        {rows.map((row) => (
          <li key={row.name}>
            {row.name} · {row.tier} · <span className="badge">{row.status}</span>
          </li>
        ))}
      </ul>
      <p>
        <Link href="/organizer">Back to the event</Link>
      </p>
    </main>
  );
}
