import "@/styles/home.css";

export default function HomeLoading() {
  return (
    <div className="hm-root hm-home" aria-busy="true" aria-live="polite">
      <main className="hm-wrap">
        <p>Loading events…</p>
      </main>
    </div>
  );
}
