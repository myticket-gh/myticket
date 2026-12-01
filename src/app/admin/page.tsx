export default function AdminHomePage() {
  return (
    <main className="ds-page" style={{ paddingTop: 24 }}>
      <h1 style={{ fontFamily: "var(--display)", fontSize: 24 }}>Admin</h1>
      <p className="muted">
        Internal tools. You must complete admin second step (authenticator app / TOTP, aal2) after
        sign-in. Passkeys ship in a later slice.
      </p>
      <p className="muted" style={{ fontSize: 14 }}>
        Email and WhatsApp codes never work for admin.
      </p>
    </main>
  );
}