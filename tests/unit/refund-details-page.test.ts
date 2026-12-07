import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const holder = vi.hoisted(() => ({
  calls: [] as string[],
  preview: { ok: false, error: "locked" } as Record<string, unknown>,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (fn: string) => {
      holder.calls.push(fn);
      if (fn === "preview_refund_details") return { data: holder.preview, error: null };
      return { data: { ok: false, error: "not_found" }, error: null };
    },
  }),
}));

const TOKEN = "0123456789abcdef0123456789abcdef";

async function renderRefund(search: Record<string, string>): Promise<{ html: string; referrer?: string | null }> {
  try {
    const mod = await import("@/app/refund-details/[token]/page");
    const element = await mod.default({
      params: Promise.resolve({ token: TOKEN }),
      searchParams: Promise.resolve(search),
    });
    return {
      html: renderToStaticMarkup(createElement("div", null, element)),
      referrer: mod.metadata?.referrer,
    };
  } catch {
    return { html: "" };
  }
}

function visibleMarkup(html: string): string {
  return html.replace(/<input\b[^>]*\btype="hidden"[^>]*>/gi, "");
}

describe("refund details buyer page", () => {
  it("starts on a tap-to-continue interstitial that does not use the token", async () => {
    holder.calls.length = 0;
    const page = await renderRefund({});
    expect(page.referrer).toBe("no-referrer");
    expect(page.html).toContain("Continue");
    expect(holder.calls).toEqual([]);
    expect(visibleMarkup(page.html)).not.toContain(TOKEN);
  });

  it("asks for a Ghana network, a MoMo number, and a name compared only with the order", async () => {
    holder.calls.length = 0;
    holder.preview = { ok: true, amount_pesewas: 10_000 };
    const page = await renderRefund({ step: "details" });
    expect(holder.calls).toEqual(["preview_refund_details"]);
    expect(page.html).toContain("GH¢");
    expect(page.html).toContain("MTN");
    expect(page.html).toContain("Telecel");
    expect(page.html).toContain(">AT<");
    expect(page.html).toContain('value="mtn"');
    expect(page.html).toContain('value="telecel"');
    expect(page.html).toContain('value="at"');
    expect(page.html).toContain("MoMo number");
    expect(page.html).toContain("Account name");
    expect(page.html).toContain("compared with the name on the order");
    expect(page.html).toContain("do not look it up");
    expect(page.html).not.toContain("locked from");
    const labels = [...page.html.matchAll(/<label\b[^>]*>([^<]*)<\/label>/g)].map((match) => match[1]);
    expect(labels).toEqual(expect.arrayContaining(["Network", "MoMo number", "Account name"]));
  });

  it("shows a real error when the link is locked", async () => {
    holder.preview = { ok: false, error: "locked" };
    const page = await renderRefund({ step: "details" });
    expect(page.html).toContain('role="alert"');
    expect(page.html).toContain("This link is locked");
    expect(page.html).not.toContain("<form");
  });

  it("shows the saved message for done=saved and does not look up a consumed token", async () => {
    holder.calls.length = 0;
    holder.preview = { ok: false, error: "used", amount_pesewas: 10_000 };
    const saved = await renderRefund({ step: "details", done: "saved" });
    expect(holder.calls).toEqual([]);
    expect(saved.html).toContain("Details saved. The owner still has to approve them. No money has been sent.");
    expect(saved.html).not.toContain("already been used");
    expect(saved.html).not.toContain('role="alert"');
    expect(saved.html).not.toContain("GH¢");
    expect(visibleMarkup(saved.html)).not.toContain(TOKEN);
    expect(saved.html).not.toContain("<form");

    holder.calls.length = 0;
    holder.preview = { ok: true, amount_pesewas: 10_000 };
    const same = await renderRefund({ step: "details", done: "saved" });
    expect(holder.calls).toEqual([]);
    expect(same.html).toBe(saved.html);
  });
});
