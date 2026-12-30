import "@/styles/gate-wave5d.css";

export default function AdminLoading() {
  return (
    <main className="screen" role="status" aria-live="polite" aria-busy="true" aria-label="Loading admin console">
      <span className="w5d-sr">Loading admin console</span>
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "var(--s10)", marginBottom: "var(--s3)" }} />
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "56px", marginBottom: "var(--s2)" }} />
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "56px", marginBottom: "var(--s2)" }} />
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "56px", marginBottom: "var(--s2)" }} />
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "56px" }} />
    </main>
  );
}
