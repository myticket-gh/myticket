import Link from "next/link";

import { eventCountLabel, type CityCount, type CityId } from "@/lib/events/home";

import { ChevronRightIcon } from "../home/icons";

function Plain({ children }: { children: string }) {
  return <span className="hm-plain">{children}</span>;
}

export function SiteFooter({
  counts,
  onCity,
}: {
  counts: CityCount[];
  onCity: (city: CityId) => void;
}) {
  return (
    <footer className="hm-foot">
      <div className="hm-wrap">
        <p className="hm-fees">Prices include all fees.</p>
        <p className="hm-pay">Pay with mobile money (MTN, Telecel or AT Money) or a bank card.</p>
        <div className="hm-foot-cols">
          <div>
            <h2>Discover</h2>
            <ul>
              <li>
                <Plain>Browse events</Plain>
              </li>
              <li>
                <a href="#weekend">This weekend</a>
              </li>
              <li>
                <Plain>Free events</Plain>
              </li>
              <li>
                <Link href="/find">Find my tickets</Link>
              </li>
            </ul>
          </div>
          <div>
            <h2>Cities</h2>
            <ul>
              {counts.map((item) => (
                <li key={item.city}>
                  <button type="button" className="hm-city-link" onClick={() => onCity(item.city)}>
                    <span>{item.city}</span>
                    <span className="hm-meta">
                      {eventCountLabel(item.count)}
                      <ChevronRightIcon />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2>Organisers</h2>
            <ul>
              <li>
                <Link href="/organizer">Sell tickets</Link>
              </li>
              <li>
                <Plain>Pricing</Plain>
              </li>
              <li>
                <Plain>Get featured</Plain>
              </li>
              <li>
                <Plain>Gate scanner</Plain>
              </li>
            </ul>
          </div>
          <div>
            <h2>Help</h2>
            <ul>
              <li>
                <Plain>Help centre</Plain>
              </li>
              <li>
                <Plain>FAQs</Plain>
              </li>
              <li>
                <Plain>Contact us</Plain>
              </li>
              <li>
                <Plain>Refund policy</Plain>
              </li>
              <li>
                <Plain>Report an event</Plain>
              </li>
            </ul>
          </div>
          <div>
            <h2>Legal</h2>
            <ul>
              <li>
                <Plain>About</Plain>
              </li>
              <li>
                <Plain>Terms</Plain>
              </li>
              <li>
                <Plain>Privacy</Plain>
              </li>
              <li>
                <Plain>Cookies</Plain>
              </li>
              <li>
                <Plain>Delete my data</Plain>
              </li>
            </ul>
          </div>
        </div>
        <p className="hm-social">Instagram, X, TikTok and WhatsApp · @myticket.gh</p>
        <p className="hm-legal">© 2026 My Ticket · Accra · Kumasi · Tema · Takoradi</p>
      </div>
    </footer>
  );
}
