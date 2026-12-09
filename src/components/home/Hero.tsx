/* eslint-disable @next/next/no-img-element -- plain img, no image optimizer in this step */
import { ChevronIcon } from "./icons";

const EAGER = new Set(["disco", "vip", "note", "pass"]);

const OBJECTS = [
  { slot: "hm-s1", file: "headphones", width: 663, height: 800 },
  { slot: "hm-s2", file: "disco", width: 716, height: 800 },
  { slot: "hm-s3", file: "vinyl", width: 788, height: 800 },
  { slot: "hm-s4", file: "speaker", width: 555, height: 800 },
  { slot: "hm-s5", file: "wristband", width: 800, height: 752 },
  { slot: "hm-s6", file: "vip", width: 800, height: 539 },
  { slot: "hm-s7", file: "note", width: 672, height: 800 },
] as const;

export function Hero({ city, cityOpen, onOpenCity }: { city: string; cityOpen: boolean; onOpenCity: () => void }) {
  return (
    <section className="hm-hero" aria-labelledby="hm-hero-heading">
      <div className="hm-wrap hm-hero-wrap">
        <div className="hm-hero-panel">
          <div className="hm-stage">
            {OBJECTS.map((object) => (
              <img
                key={object.file}
                className={`hm-o3 ${object.slot}`}
                src={`/home/3d/${object.file}.webp`}
                alt=""
                width={object.width}
                height={object.height}
                decoding="async"
                loading={EAGER.has(object.file) ? "eager" : "lazy"}
                draggable={false}
              />
            ))}
            <picture className="hm-o3 hm-s8">
              <source media="(max-width: 767px)" srcSet="/home/3d/wristband.webp" />
              <img src="/home/3d/pass.webp" alt="" width={502} height={800} decoding="async" loading="eager" draggable={false} />
            </picture>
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
        </div>
      </div>
    </section>
  );
}
