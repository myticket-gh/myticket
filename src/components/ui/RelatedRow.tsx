import { SiteLink } from "@/components/shell/SiteLink";

import { Badge } from "./Badge";
import { MoneyText } from "./MoneyText";
import { PosterSlot } from "./PosterSlot";

export type RelatedEvent = {
  href: string;
  title: string;
  when: string;
  venue: string;
  pesewas: number;
  poster?: string | null;
  featured?: boolean;
};

export function RelatedRow({
  title,
  events,
  max,
  note = "",
}: {
  title: string;
  events: RelatedEvent[];
  max: 4 | 6;
  note?: string;
}) {
  const shown = events.slice(0, max);
  if (shown.length === 0) return null;
  return (
    <section className="sc-stack" aria-label={title}>
      <h2>{title}</h2>
      {note ? <p>{note}</p> : null}
      <div className="sc-related">
        {shown.map((event) => (
          <SiteLink key={`${event.title}-${event.when}`} href={event.href}>
            <PosterSlot src={event.poster} alt="" />
            <span className="sc-related-body">
              <span className="sc-related-badge">{event.featured ? <Badge tone="featured" /> : null}</span>
              <span className="sc-related-meta">{event.when}</span>
              <span className="sc-related-title" title={event.title}>
                {event.title}
              </span>
              <span className="sc-related-meta" title={event.venue}>
                {event.venue}
              </span>
              <MoneyText pesewas={event.pesewas} />
            </span>
          </SiteLink>
        ))}
      </div>
    </section>
  );
}
