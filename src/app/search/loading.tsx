import "@/styles/home.css";
import "@/styles/discover.css";

export default function Loading() {
  return (
    <div className="hm-root">
      <main className="br-page" data-browse="skeleton" aria-busy="true" aria-live="polite">
        <header className="br-head">
          <div className="br-head-copy">
            <h1>Search events</h1>
            <div className="br-skel-copy" aria-hidden="true">
              <span style={{ width: "96px" }} />
            </div>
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
                <span className="br-skel-thumb" />
                <span className="br-skel-copy">
                  <span />
                  <span />
                  <span />
                </span>
              </li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  );
}
