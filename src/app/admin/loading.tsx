export default function AdminLoading() {
  return (
    <main className="screen" role="status" aria-live="polite" aria-busy="true" aria-label="Loading admin console">
      <p>Loading admin console</p>
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "var(--s10)", marginBottom: "var(--s3)" }} />
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "56px", marginBottom: "var(--s2)" }} />
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "56px", marginBottom: "var(--s2)" }} />
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "56px", marginBottom: "var(--s2)" }} />
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "56px" }} />
    </main>
  );
}
