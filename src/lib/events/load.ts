import { cache } from "react";

import { createTtlCache } from "@/lib/cache/ttl-cache";
import { allInPesewas } from "@/lib/checkout/server";
import { isLocalPreview, memoryStore } from "@/lib/checkout/memory";
import { displayEventFromSeed } from "@/lib/events/display";
import type { PublicEvent, PublicTier } from "@/lib/events/types";
import { createPublicClient } from "@/lib/supabase/server";

type RemoteTier = {
  id: string;
  name: string;
  price_pesewas: number;
  admits_count: number;
  remaining: number;
};

type RemoteEvent = {
  found?: boolean;
  private?: boolean;
  id?: string;
  slug?: string;
  title?: string;
  venue?: string;
  description?: string;
  starts_at?: string;
  ends_at?: string;
  host_name?: string;
  poster_url?: string;
  is_example?: boolean;
  status?: string;
  tiers?: RemoteTier[];
  cap_blocked?: boolean;
  whatsapp_sales?: boolean;
};

export const STAND_IN_POSTER = "/posters/example-poster.svg";

/** Short-TTL in-isolate cache for public (non-private) event lookups. */
const publicEventCache = createTtlCache<PublicEvent | null>({
  freshMs: 20_000,
  staleMs: 120_000,
  maxEntries: 200,
});

export function clearPublicEventCache(): void {
  publicEventCache.clear();
}

export function posterOrStandIn(url: string | null | undefined): string {
  return url || STAND_IN_POSTER;
}

function mapRemote(data: RemoteEvent): PublicEvent | null {
  if (!data.found) return null;
  if (data.private) {
    return {
      id: data.id ?? "",
      slug: data.slug ?? "",
      title: "Private event",
      venue: "",
      description: "",
      startsAt: "",
      endsAt: "",
      hostName: "",
      posterUrl: "",
      isExample: false,
      status: "published",
      privateLocked: true,
      capBlocked: false,
      whatsappSales: false,
      tiers: [],
    };
  }
  const tiers: PublicTier[] = (data.tiers ?? []).map((tier) => ({
    id: tier.id,
    name: tier.name,
    pricePesewas: tier.price_pesewas,
    admitsCount: tier.admits_count,
    remaining: tier.remaining,
  }));
  const ended = data.ends_at ? new Date(data.ends_at).getTime() < Date.now() : false;
  const status = ended ? "ended" : data.status === "cancelled" ? "cancelled" : "published";
  return {
    id: data.id ?? "",
    slug: data.slug ?? "",
    title: data.title ?? "Event",
    venue: data.venue ?? "",
    description: data.description ?? "",
    startsAt: data.starts_at ?? "",
    endsAt: data.ends_at ?? "",
    hostName: data.host_name ?? "",
    posterUrl: posterOrStandIn(data.poster_url),
    isExample: Boolean(data.is_example),
    status,
    privateLocked: false,
    capBlocked: Boolean(data.cap_blocked),
    whatsappSales: data.whatsapp_sales !== false,
    tiers,
  };
}

type RemoteLookup = { status: "found"; event: PublicEvent | null } | { status: "error" };

/** One lookup per request. A failed lookup is not stored as "not on sale". */
export const loadPublicEvent = cache(fetchPublicEvent);

export function isPublicEventUnavailable(error: unknown): boolean {
  return error instanceof Error && error.message === "public_event_unavailable";
}

export async function fetchPublicEvent(slug: string, key = ""): Promise<PublicEvent | null> {
  if (isLocalPreview()) {
    const stored = memoryStore().getEvent(slug, key);
    if (stored) return stored;
    return displayEventFromSeed(slug);
  }
  if (!key) {
    const cached = await publicEventCache.getOrLoad(slug, async () => {
      const lookup = await loadRemoteEvent(slug, "");
      if (lookup.status === "error") throw new Error("public_event_unavailable");
      return lookup.event;
    });
    if (cached) return cached;
    return displayEventFromSeed(slug);
  }
  const lookup = await loadRemoteEvent(slug, key);
  if (lookup.status === "error") throw new Error("public_event_unavailable");
  if (lookup.event) return lookup.event;
  return displayEventFromSeed(slug);
}

async function loadRemoteEvent(slug: string, key = ""): Promise<RemoteLookup> {
  let eventTimer: ReturnType<typeof setTimeout> | undefined;
  let flagTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    const supabase = createPublicClient();
    const { data, error } = await Promise.race([
      supabase.rpc("public_event", { p_slug: slug, p_key: key }),
      new Promise<never>((_, reject) => {
        eventTimer = setTimeout(() => reject(new Error("public_event timed out")), 4000);
      }),
    ]);
    if (error) return { status: "error" };
    if (!data) return { status: "found", event: null };
    const mapped = mapRemote(data as RemoteEvent);
    if (!mapped || mapped.privateLocked || !mapped.id) return { status: "found", event: mapped };
    try {
      const flag = await Promise.race([
        supabase.rpc("event_has_date_change", { p_event_id: mapped.id }),
        new Promise<null>((resolve) => {
          flagTimer = setTimeout(() => resolve(null), 1500);
        }),
      ]);
      if (flag && typeof flag === "object" && "data" in flag && flag.data === true) mapped.postponed = true;
    } catch {
      return { status: "found", event: mapped };
    } finally {
      if (flagTimer) clearTimeout(flagTimer);
    }
    return { status: "found", event: mapped };
  } catch {
    return { status: "error" };
  } finally {
    if (eventTimer) clearTimeout(eventTimer);
  }
}

export function tierAllIn(tier: PublicTier): number {
  return allInPesewas(tier.pricePesewas, tier.admitsCount);
}
