import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { whatsappEventLink } from "@/lib/whatsapp/link";

describe("whatsapp event link", () => {
  it("uses the slug, not a long or emoji title", () => {
    const title = "Aleksandra Wiśniewska-Kowalczyk presents a night " + "🎉".repeat(20);
    const slug = "accra-sunset-sessions";
    const href = whatsappEventLink(slug);
    expect(href.startsWith("https://wa.me/")).toBe(true);
    expect(href).toContain(encodeURIComponent(slug));
    expect(href).not.toContain("Aleksandra");
    expect(href).not.toContain(title);
    const html = renderToStaticMarkup(createElement("a", { href }, "Get tickets on WhatsApp"));
    expect(html).toContain('href="https://wa.me/');
    expect(html).toContain("Get tickets on WhatsApp");
    expect(html).not.toContain("🎉");
  });
});
