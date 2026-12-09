import { describe, expect, it } from "vitest";

import { footerHref, headerHref, missingQueryLine, previewErrorAction, searchResultsHref } from "@/lib/nav/public-links";

describe("public links", () => {
  it("keeps the search query in the results path", () => {
    expect(searchResultsHref("  Highlife Night  ")).toBe("/search?q=Highlife%20Night");
    expect(searchResultsHref("a&b=<c>")).toBe("/search?q=a%26b%3D%3Cc%3E");
    expect(searchResultsHref("   ")).toBe("/search");
    expect(headerHref.explore).toBe("/search");
    expect(footerHref.browse).toBe("/search");
  });

  it("shows the query only when one was asked for", () => {
    expect(missingQueryLine(null)).toBe("This page is not on My Ticket.");
    expect(missingQueryLine("  ")).toBe("This page is not on My Ticket.");
    expect(missingQueryLine('highlife <script>')).toBe("We couldn't find a page for “highlife <script>” yet.");
  });

  it("throws the preview error only on local with the test trigger", () => {
    expect(previewErrorAction("local", "1")).toBe("throw");
    expect(previewErrorAction("local", undefined)).toBe("missing");
    expect(previewErrorAction("local", "0")).toBe("missing");
    expect(previewErrorAction("staging", "1")).toBe("missing");
    expect(previewErrorAction("production", "1")).toBe("missing");
  });
});