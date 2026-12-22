import { ChevronIcon } from "./icons";

export function Hero({ city, cityOpen, onOpenCity }: { city: string; cityOpen: boolean; onOpenCity: () => void }) {
  return (
    <section className="hm-hero" aria-labelledby="hm-hero-heading">
      <div className="hm-hero-grain" aria-hidden="true" />
      <div className="hm-wrap hm-hero-wrap">
        <div className="hm-hero-copy">
          <h1 id="hm-hero-heading" className="hm-hero-h" aria-labelledby="hm-hero-words hm-city-name">
            <span id="hm-hero-words">
              What’s on
              <br />
              in
            </span>{" "}
            <button
              type="button"
              className="hm-city-btn"
              aria-haspopup="dialog"
              aria-expanded={cityOpen}
              aria-controls="hm-city-sheet"
              aria-label={`${city}, change city`}
              onClick={onOpenCity}
            >
              <span id="hm-city-name" className="hm-city-name">{city}</span>
              <ChevronIcon />
            </button>
          </h1>
          <p className="hm-lede">Concerts, parties, comedy and more. Prices include all fees.</p>
          <a className="hm-btn" href="#events">
            Explore events
          </a>
        </div>
      </div>
    </section>
  );
}
