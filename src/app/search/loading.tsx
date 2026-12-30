import "@/styles/home.css";
import "@/styles/discover.css";

export default function Loading() {
  return (
    <div className="hm-root">
      <main className="br-page" data-browse="skeleton" aria-busy="true" aria-live="polite">
        <header className="br-head">
          <div className="br-head-copy">
            <h1>Search events</h1>
            <div className="br-skel-line br-skel-line-short" aria-hidden="true" />
          </div>
        </header>
        <div className="br-skel">
          <p className="br-sr">Loading events</p>
          <div className="br-skel-row" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <ul className="br-list" aria-hidden="true">
            {Array.from({ length: 6 }, (_, index) => (
              <li key={index} className="br-skel-card">
                <div className="br-skel-poster" />
                <div className="br-skel-line" />
                <div className="br-skel-line br-skel-line-short" />
              </li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  );
}
