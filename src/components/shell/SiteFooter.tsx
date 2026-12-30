import { eventCountLabel, type CityCount, type CityId } from "@/lib/events/home";
import { footerHref } from "@/lib/nav/public-links";

import { SiteLink } from "./SiteLink";

import { ChevronRightIcon } from "../home/icons";

export function SiteFooter({
  counts,
  onCity,
}: {
  counts: CityCount[];
  /** When omitted (server-rendered shells), city rows link to `/?city=`. */
  onCity?: (city: CityId) => void;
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
                <SiteLink href={footerHref.browse}>Browse events</SiteLink>
              </li>
              <li>
                <SiteLink href={footerHref.weekend}>This weekend</SiteLink>
              </li>
              <li>
                <SiteLink href={footerHref.free}>Free events</SiteLink>
              </li>
              <li>
                <SiteLink href={footerHref.find}>Find my tickets</SiteLink>
              </li>
            </ul>
          </div>
          <div className="hm-foot-cities">
            <h2>Cities</h2>
            <ul>
              {counts.map((item) => (
                <li key={item.city}>
                  {onCity ? (
                    <button type="button" className="hm-city-link" onClick={() => onCity(item.city)}>
                      <span>{item.city}</span>
                      <span className="hm-meta">
                        {eventCountLabel(item.count)}
                        <ChevronRightIcon />
                      </span>
                    </button>
                  ) : (
                    <SiteLink className="hm-city-link" href={`/?city=${encodeURIComponent(item.city)}`}>
                      <span>{item.city}</span>
                      <span className="hm-meta">
                        {eventCountLabel(item.count)}
                        <ChevronRightIcon />
                      </span>
                    </SiteLink>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2>Organisers</h2>
            <ul>
              <li>
                <SiteLink href="/organizer">Sell tickets</SiteLink>
              </li>
              <li>
                <SiteLink href={footerHref.pricing}>Pricing</SiteLink>
              </li>
              <li>
                <SiteLink href={footerHref.featured}>Get featured</SiteLink>
              </li>
              <li>
                <SiteLink href={footerHref.scanner}>Gate scanner</SiteLink>
              </li>
            </ul>
          </div>
          <div>
            <h2>Help</h2>
            <ul>
              <li>
                <SiteLink href={footerHref.help}>Help centre</SiteLink>
              </li>
              <li>
                <SiteLink href={footerHref.faqs}>FAQs</SiteLink>
              </li>
              <li>
                <SiteLink href={footerHref.contact}>Contact us</SiteLink>
              </li>
              <li>
                <SiteLink href={footerHref.refunds}>Refund policy</SiteLink>
              </li>
              <li>
                <SiteLink href={footerHref.report}>Report an event</SiteLink>
              </li>
            </ul>
          </div>
          <div>
            <h2>Legal</h2>
            <ul>
              <li>
                <SiteLink href={footerHref.about}>About</SiteLink>
              </li>
              <li>
                <SiteLink href={footerHref.terms}>Terms</SiteLink>
              </li>
              <li>
                <SiteLink href={footerHref.privacy}>Privacy</SiteLink>
              </li>
              <li>
                <SiteLink href={footerHref.cookies}>Cookies</SiteLink>
              </li>
              <li>
                <SiteLink href={footerHref.deleteData}>Delete my data</SiteLink>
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
