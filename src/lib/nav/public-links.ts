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
