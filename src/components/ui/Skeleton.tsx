export function Skeleton({ label = "Loading" }: { label?: string }) {
  return (
    <div className="sc-skeleton" aria-busy="true">
      <span />
      <span />
      <span />
      <span className="sc-sr">{label}</span>
    </div>
  );
}
