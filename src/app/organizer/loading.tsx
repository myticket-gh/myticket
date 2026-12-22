export default function OrganizerLoading() {
  return (
    <main className="screen organiser" role="status" aria-live="polite" aria-busy="true" aria-label="Loading organiser hub">
      <p>Loading organiser hub</p>
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "var(--s10)", marginBottom: "var(--s3)" }} />
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "72px", marginBottom: "var(--s3)" }} />
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "72px", marginBottom: "var(--s3)" }} />
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "72px" }} />
    </main>
  );
}
