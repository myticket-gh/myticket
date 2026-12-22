export default function AccountLoading() {
  return (
    <main className="screen" role="status" aria-live="polite" aria-busy="true" aria-label="Loading account">
      <p>Loading account</p>
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "var(--s10)", marginBottom: "var(--s3)" }} />
      <div className="skeleton" aria-hidden="true" style={{ width: "64%", marginBottom: "var(--s3)" }} />
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "88px", marginBottom: "var(--s3)" }} />
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "88px" }} />
    </main>
  );
}
