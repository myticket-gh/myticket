import "@/styles/home.css";
import "@/styles/discover.css";

export default function HomeLoading() {
  return (
    <div className="hm-root hm-home" aria-busy="true" aria-live="polite">
      <main className="br-page" data-browse="skeleton">
        <div className="br-skel" aria-hidden="true">
          <div className="br-skel-row">
            <span />
            <span />
            <span />
          </div>
          <ul className="br-list">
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
