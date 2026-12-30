import "@/styles/home.css";
import "@/styles/discover.css";

export default function HomeLoading() {
  return (
    <div className="hm-root hm-home" aria-busy="true" aria-live="polite">
      <main className="br-page" data-browse="skeleton">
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
