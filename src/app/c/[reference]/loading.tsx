export default function CheckoutLoading() {
  return (
    <main className="screen" role="status" aria-live="polite" aria-busy="true" aria-label="Loading checkout">
      <p>Loading checkout</p>
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "var(--s10)", marginBottom: "var(--s3)" }} />
      <div className="skeleton" aria-hidden="true" style={{ width: "72%", marginBottom: "var(--s3)" }} />
      <div className="skeleton" aria-hidden="true" style={{ minHeight: "120px", marginBottom: "var(--s3)" }} />
      <div className="skeleton" aria-hidden="true" style={{ width: "48%" }} />
    </main>
  );
}
