import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PassScreen } from "@/components/ticket/PassScreen";
import { WORST_TICKET_NAMES } from "@/lib/tickets/examples";
import { FIND_MESSAGE, requestTicketCode, resetRecoveryCodes } from "@/lib/tickets/find";
import { qrSvg } from "@/lib/tickets/qr";
import { applePassDocument, applePassReady, googleSaveUrl, googleWalletConfigured } from "@/lib/tickets/wallet";
import { POST as findPost } from "@/app/api/tickets/find/route";
import { GET as appleGet } from "@/app/api/tickets/wallet/apple/route";

describe("ticket pass screen", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetRecoveryCodes();
  });

  it("draws a dark-on-light QR and hides wallet buttons", async () => {
    const svg = await qrSvg("M1.example");
    expect(svg).toContain("#16120E");
    expect(svg.toLowerCase()).toContain("#ffffff");
    const html = renderToStaticMarkup(
      createElement(PassScreen, {
        heading: "h1",
        title: "Example: Long Name Night",
        example: true,
        tickets: WORST_TICKET_NAMES.map((holderName, index) => ({ token: `token-${index}`, holderName })),
        selected: 0,
        svg,
        seconds: 10,
        backupCode: null,
        onShowBackup: () => undefined,
        googleWalletUrl: null,
      }),
    );
    expect(html).toContain("Example");
    expect(html).toContain("A".repeat(60));
    expect(html).toContain("阿梅");
    expect(html).toContain("🎉");
    expect(html).toContain("Add to Home Screen");
    expect(html).toContain("countdown-num");
    expect(html).not.toContain("Apple Wallet");
    expect(html).not.toContain("Google Wallet");
    expect(html).not.toContain("Show backup code</button>HNK");
    expect(html).toContain("#FFFFFF");
  });

  it("keeps Apple Wallet hidden and Google Wallet off without an issuer", async () => {
    expect(applePassReady()).toBe(false);
    expect(googleWalletConfigured()).toBe(false);
    expect(applePassDocument({
      token: "abcd",
      holderName: "Ama",
      privateKey: new Uint8Array(32),
      revocation: 0,
      title: "Night",
      venue: "Accra",
      startsAt: null,
      endsAt: null,
    })).toBeNull();
    expect(await googleSaveUrl({
      token: "abcd",
      holderName: "Ama",
      privateKey: new Uint8Array(32),
      revocation: 0,
      title: "Night",
      venue: "Accra",
      startsAt: null,
      endsAt: null,
    })).toBeNull();
    vi.stubEnv("APPLE_WALLET_ENABLED", "true");
    const response = await appleGet();
    expect(response.status).toBe(404);
  });

  it("does not say whether a contact has tickets, and refuses a huge body", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const response = await findPost(
      new Request("http://local/api/tickets/find", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contact: "nobody@example.test", channel: "email" }),
      }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { message?: string; links?: string[] };
    expect(body.message).toBe(FIND_MESSAGE);
    expect(body.links).toBeUndefined();
    await requestTicketCode("nobody@example.test", "email");

    const huge = await findPost(
      new Request("http://local/api/tickets/find", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Content-Length": "9000" },
        body: "x".repeat(9000),
      }),
    );
    expect(huge.status).toBe(413);
  });
});
