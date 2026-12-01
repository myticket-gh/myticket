export default function AdminHomePage() {
  return (
    <main className="ds-page" style={{ paddingTop: 24 }}>
      <h1 style={{ fontFamily: "var(--display)", fontSize: 24 }}>Admin</h1>
      <p className="muted">
        Internal tools. Second factor (passkey / TOTP) is required on staging — Slice 0 shell only.
      </p>
      <p className="muted" style={{ fontSize: 14 }}>
        Email and WhatsApp codes never work for admin.
      </p>
    </main>
  );
}