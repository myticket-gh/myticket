"use client";

/* eslint-disable @next/next/no-img-element -- plain img, no image optimizer in this step */

import Link from "next/link";
import { useEffect, useRef } from "react";

const RINGS = [
  ["p04", "p09", "p14", "p05", "p10", "p01", "p06", "p11"],
  ["p07", "p12", "p03", "p08", "p13", "p04", "p09", "p14", "p05", "p10", "p01", "p06"],
  ["p10", "p01", "p06", "p11", "p02", "p07", "p12", "p03", "p08", "p13", "p04", "p09", "p14", "p05", "p10", "p01"],
] as const;

export function SellBand() {
  const orbit = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = orbit.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const watcher = new IntersectionObserver(([entry]) => {
      node.classList.toggle("hm-paused", !entry?.isIntersecting);
    });
    watcher.observe(node);
    return () => watcher.disconnect();
  }, []);

  return (
    <section className="hm-sell" id="sell" aria-labelledby="hm-sell-heading">
      <div className="hm-orbit" ref={orbit} aria-hidden="true">
        {RINGS.map((ring, ringIndex) => (
          <div key={ringIndex} className={`hm-ring hm-ring-${ringIndex + 1}`}>
            {ring.map((poster, posterIndex) => (
              <span key={`${ringIndex}-${posterIndex}`} className="hm-rp" style={{ ["--hm-i" as string]: posterIndex, ["--hm-n" as string]: ring.length }}>
                <img src={`/home/posters/${poster}-s.jpg`} alt="" width={240} height={240} loading="eager" decoding="async" />
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="hm-sell-copy">
        <h2 className="hm-sr" id="hm-sell-heading">Sell tickets</h2>
        <Link className="hm-btn" href="/organizer">
          Sell tickets on My Ticket
        </Link>
        <p>Create an event page and sell tickets in Ghana cedis. Buyers pay with mobile money or card.</p>
      </div>
    </section>
  );
}
