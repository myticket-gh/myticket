import { CITIES, type CityId } from "@/lib/events/home";
import type { AppEnvironment } from "@/lib/runtime-env";

export function searchResultsHref(query: string): string {
  const q = query.trim();
  if (!q) return "/search";
  return `/search?q=${encodeURIComponent(q)}`;
}

export const headerHref = {
  explore: searchResultsHref(""),
  help: "/help",
  ticket: "/find",
} as const;

export const footerHref = {
  browse: searchResultsHref(""),
  weekend: "/#weekend",
  free: "/free",
  find: "/find",
  pricing: "/pricing",
  featured: "/featured",
  scanner: "/gate/example",
  help: "/help",
  faqs: "/faqs",
  contact: "/contact",
  refunds: "/refunds",
  report: "/report",
  about: "/about",
  terms: "/terms",
  privacy: "/privacy",
  cookies: "/cookies",
  deleteData: "/delete-my-data",
} as const;

export function missingQueryLine(query: string | null | undefined): string {
  const q = query?.trim() ?? "";
  if (!q) return "This page is not on My Ticket.";
  return `We couldn't find a page for “${q}” yet.`;
}

/** The preview route throws only for a local test. Staging and production render not-found. */
export function previewErrorAction(environment: AppEnvironment, trigger: string | undefined): "throw" | "missing" {
  if (environment === "local" && trigger === "1") return "throw";
  return "missing";
}

/** Routes linked from the public chrome that do not have a page yet. */
const UNBUILT_PATHS = new Set([
  "/help",
  "/free",
  "/pricing",
  "/featured",
  "/faqs",
  "/contact",
  "/refunds",
  "/report",
  "/about",
  "/terms",
  "/privacy",
  "/cookies",
  "/delete-my-data",
]);

export function hrefPath(href: string): string {
  const withoutHash = href.split("#")[0] ?? href;
  const path = withoutHash.split("?")[0] ?? withoutHash;
  return path === "" ? "/" : path;
}

/** False for links whose page is not built, so Next does not prefetch a 404. */
export function prefetchTarget(href: string): boolean {
  return !UNBUILT_PATHS.has(hrefPath(href));
}

export function matchCity(value: string | null | undefined): CityId | null {
  if (!value) return null;
  const trimmed = value.trim().toLowerCase();
  const found = CITIES.find((city) => city.toLowerCase() === trimmed);
  return found ?? null;
}

/** A launch city named in the query (`city`) or a path segment. */
export function cityFromUrl(search: string, pathname = ""): CityId | null {
  const query = search.startsWith("?") ? search.slice(1) : search;
  const fromQuery = matchCity(new URLSearchParams(query).get("city"));
  if (fromQuery) return fromQuery;
  for (const part of pathname.split("/")) {
    if (!part) continue;
    let decoded = part;
    try {
      decoded = decodeURIComponent(part);
    } catch {
      decoded = part;
    }
    const fromPath = matchCity(decoded);
    if (fromPath) return fromPath;
  }
  return null;
}

/**
 * Not-found and error city buttons keep going home when the URL does not name a city.
 * When it does, the clicked city is carried on the homepage link.
 */
export function cityLinkTarget(clicked: CityId, knownFromUrl: CityId | null): string {
  if (!knownFromUrl) return "/";
  return `/?city=${encodeURIComponent(clicked)}`;
}
