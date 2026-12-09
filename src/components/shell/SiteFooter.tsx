import Link from "next/link";

import { eventCountLabel, type CityCount, type CityId } from "@/lib/events/home";
import { footerHref } from "@/lib/nav/public-links";

import { ChevronRightIcon } from "../home/icons";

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
                <Link href={footerHref.browse}>Browse events</Link>
              </li>
              <li>
                <Link href={footerHref.weekend}>This weekend</Link>
              </li>
              <li>
                <Link href={footerHref.free}>Free events</Link>
              </li>
              <li>
                <Link href={footerHref.find}>Find my tickets</Link>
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
                <Link href={footerHref.pricing}>Pricing</Link>
              </li>
              <li>
                <Link href={footerHref.featured}>Get featured</Link>
              </li>
              <li>
                <Link href={footerHref.scanner}>Gate scanner</Link>
              </li>
            </ul>
          </div>
          <div>
            <h2>Help</h2>
            <ul>
              <li>
                <Link href={footerHref.help}>Help centre</Link>
              </li>
              <li>
                <Link href={footerHref.faqs}>FAQs</Link>
              </li>
              <li>
                <Link href={footerHref.contact}>Contact us</Link>
              </li>
              <li>
                <Link href={footerHref.refunds}>Refund policy</Link>
              </li>
              <li>
                <Link href={footerHref.report}>Report an event</Link>
              </li>
            </ul>
          </div>
          <div>
            <h2>Legal</h2>
            <ul>
              <li>
                <Link href={footerHref.about}>About</Link>
              </li>
              <li>
                <Link href={footerHref.terms}>Terms</Link>
              </li>
              <li>
                <Link href={footerHref.privacy}>Privacy</Link>
              </li>
              <li>
                <Link href={footerHref.cookies}>Cookies</Link>
              </li>
              <li>
                <Link href={footerHref.deleteData}>Delete my data</Link>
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
