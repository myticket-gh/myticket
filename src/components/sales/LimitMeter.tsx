import Link from "next/link";

import { formatCedis } from "@/lib/fees/quote";

import type { SalesMeter } from "@/lib/sales/limits";

export function LimitMeter({ meter, eventId }: { meter: SalesMeter; eventId: string }) {
  const paused = meter.usedPesewas >= meter.capPesewas;
  const width = meter.capPesewas > 0 ? Math.min(100, Math.round((meter.usedPesewas / meter.capPesewas) * 100)) : 100;
  return (
    <section className="limit-card" aria-labelledby="limit-meter-title">
      <h2 id="limit-meter-title">{meter.graduated ? "Event sales limit" : "New organiser limit"}</h2>
      <p>
        {formatCedis(meter.usedPesewas)} of {formatCedis(meter.capPesewas)} used
        {meter.graduated ? " on this event." : " across your events."}
        {meter.over ? " A late payment crossed the limit. New sales stay paused." : ""}
      </p>
      <div className="limit-meter" aria-hidden="true">
        <span style={{ width: `${width}%` }} />
      </div>
      <p>
        <Link href="/organizer/limits">How limits work</Link>
        {paused ? (
          <>
            {" · "}
            <Link href={`/organizer/events/${eventId}/paused`}>Sales are paused</Link>
          </>
        ) : (
          <>
            {" · "}
            <Link href={`/organizer/events/${eventId}/limit`}>Request a higher limit</Link>
          </>
        )}
      </p>
    </section>
  );
}
