import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PassScreen } from "@/components/ticket/PassScreen";
import { WORST_TICKET_NAMES } from "@/lib/tickets/examples";
import { FIND_MESSAGE, requestTicketCode, resetRecoveryCodes } from "@/lib/tickets/find";
import { qrSvg } from "@/lib/tickets/qr";
import { applePassDocument, applePassReady, googleSaveUrl, googleWalletConfigured } from "@/lib/tickets/wallet";
import { generateKeyPairSync } from "node:crypto";
import { decodeJwt } from "jose";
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
        title: "Long Name Night",
        tickets: WORST_TICKET_NAMES.map((holderName, index) => ({ token: `token-${index}`, holderName })),
        selected: 0,
        svg,
        seconds: 10,
        backupCode: null,
        onShowBackup: () => undefined,
        googleWalletUrl: null,
        walletLabel: null,
      }),
    );
    expect(html).toContain("Long Name Night");
    expect(html).not.toContain(">Example<");
    expect(html).toContain("A".repeat(60));
    expect(html).toContain("阿梅");
    expect(html).toContain("🎉");
    expect(html).toContain("Ticket 1 of");
    expect(html).toContain("countdown-num");
    expect(html).not.toContain("Apple Wallet");
    expect(html).not.toContain("Google Wallet");
    const withWallet = renderToStaticMarkup(
      createElement(PassScreen, {
        heading: "h1",
        title: "Long Name Night",
        tickets: [{ token: "token-0", holderName: "Ama Mensah" }],
        selected: 0,
        svg,
        seconds: null,
        backupCode: null,
        onShowBackup: () => undefined,
        googleWalletUrl: "https://pay.google.com/gp/v/save/example-jwt",
        walletLabel: "Add to Google Wallet",
      }),
    );
    expect(withWallet).toContain("https://pay.google.com/gp/v/save/example-jwt");
    expect(withWallet).toContain("Show backup code");
    expect(withWallet).toContain("Add to Google Wallet");
    expect(withWallet).not.toContain("enUS_add_to_google_wallet_add-wallet-badge.svg");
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

  it("creates the Google Wallet class and saves a link with no private key", async () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    vi.stubEnv("GOOGLE_WALLET_ISSUER_ID", "3388000000012345678");
    vi.stubEnv("GOOGLE_WALLET_SERVICE_ACCOUNT_JSON", JSON.stringify({
      client_email: "wallet@example.iam.gserviceaccount.com",
      private_key: pem,
    }));
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url}`);
      const body = typeof init?.body === "string" ? init.body : "";
      expect(body).not.toContain("privateKey");
      if (String(url).includes("oauth2.googleapis.com")) {
        return new Response(JSON.stringify({ access_token: "ya29.test" }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: { code: 409 } }), { status: 409 });
    });
    const secret = new Uint8Array(32).fill(9);
    const url = await googleSaveUrl({
      token: Buffer.from(new Uint8Array(16).fill(3)).toString("base64url"),
      holderName: "Ama Mensah",
      privateKey: secret,
      revocation: 0,
      title: "Night",
      venue: "Accra",
      startsAt: "2027-04-04T16:00:00.000Z",
      endsAt: "2027-04-04T18:00:00.000Z",
      eventId: "66666666-6666-6666-6666-666666666666",
    });
    expect(googleWalletConfigured()).toBe(true);
    expect(url).toMatch(/^https:\/\/pay\.google\.com\/gp\/v\/save\//);
    expect(calls.some((call) => call.includes("/walletobjects/v1/eventTicketClass"))).toBe(true);
    expect(url).not.toContain(Buffer.from(secret).toString("base64url"));
    expect(url).not.toContain(Buffer.from(secret).toString("base64"));
  });

  it("puts website origins and an expiry on the Google save JWT", async () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    vi.stubEnv("GOOGLE_WALLET_ISSUER_ID", "3388000000012345678");
    vi.stubEnv("GOOGLE_WALLET_SERVICE_ACCOUNT_JSON", JSON.stringify({
      client_email: "wallet@example.iam.gserviceaccount.com",
      private_key: pem,
    }));
    vi.stubEnv("APP_ORIGIN", "https://myticket.gh");
    vi.stubEnv("APP_STAGING_ORIGIN", "https://staging.myticket.gh");
    vi.stubGlobal("fetch", async (url: string) => {
      if (String(url).includes("oauth2.googleapis.com")) {
        return new Response(JSON.stringify({ access_token: "ya29.test" }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: { code: 409 } }), { status: 409 });
    });
    const secret = new Uint8Array(32).fill(8);
    const url = await googleSaveUrl({
      token: Buffer.from(new Uint8Array(16).fill(4)).toString("base64url"),
      holderName: "Ama Mensah",
      privateKey: secret,
      revocation: 0,
      title: "Night",
      venue: "Accra",
      startsAt: "2027-04-04T16:00:00.000Z",
      endsAt: "2027-04-04T18:00:00.000Z",
      eventId: "88888888-8888-8888-8888-888888888888",
    });
    expect(url).toMatch(/^https:\/\/pay\.google\.com\/gp\/v\/save\//);
    const claims = decodeJwt(url!.slice("https://pay.google.com/gp/v/save/".length));
    expect(claims.origins).toEqual(["https://myticket.gh", "https://staging.myticket.gh"]);
    expect(typeof claims.exp).toBe("number");
    expect(Number(claims.exp)).toBeGreaterThan(Number(claims.iat));
    expect(Number(claims.exp) - Number(claims.iat)).toBeLessThanOrEqual(60 * 60 * 24);
  });

  it("keeps only a bare https origin in the Google save JWT", async () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    vi.stubEnv("GOOGLE_WALLET_ISSUER_ID", "3388000000012345678");
    vi.stubEnv("GOOGLE_WALLET_SERVICE_ACCOUNT_JSON", JSON.stringify({
      client_email: "wallet@example.iam.gserviceaccount.com",
      private_key: pem,
    }));
    vi.stubEnv("APP_ORIGIN", "https://user:secret@tickets.example:8443/c/mt_secretvalue?reference=free_abc#frag");
    vi.stubEnv("APP_STAGING_ORIGIN", "https://staging.myticket.gh:8443/");
    vi.stubGlobal("fetch", async (url: string) => {
      if (String(url).includes("oauth2.googleapis.com")) {
        return new Response(JSON.stringify({ access_token: "ya29.test" }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: { code: 409 } }), { status: 409 });
    });
    const url = await googleSaveUrl({
      token: Buffer.from(new Uint8Array(16).fill(6)).toString("base64url"),
      holderName: "Ama Mensah",
      privateKey: new Uint8Array(32).fill(8),
      revocation: 0,
      title: "Night",
      venue: "Accra",
      startsAt: "2027-04-04T16:00:00.000Z",
      endsAt: "2027-04-04T18:00:00.000Z",
      eventId: "99999999-9999-9999-9999-999999999999",
    });
    expect(url).toMatch(/^https:\/\/pay\.google\.com\/gp\/v\/save\//);
    const claims = decodeJwt(url!.slice("https://pay.google.com/gp/v/save/".length));
    expect(claims.origins).toEqual(["https://myticket.gh", "https://staging.myticket.gh:8443"]);
    const dumped = JSON.stringify(claims);
    expect(dumped).not.toContain("user:secret");
    expect(dumped).not.toContain("mt_secretvalue");
    expect(dumped).not.toContain("free_abc");
  });

  it("drops a staging origin that is not a bare https origin", async () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    vi.stubEnv("GOOGLE_WALLET_ISSUER_ID", "3388000000012345678");
    vi.stubEnv("GOOGLE_WALLET_SERVICE_ACCOUNT_JSON", JSON.stringify({
      client_email: "wallet@example.iam.gserviceaccount.com",
      private_key: pem,
    }));
    vi.stubEnv("APP_ORIGIN", "https://tickets.example:8443");
    vi.stubEnv("APP_STAGING_ORIGIN", "https://user:pass@staging.myticket.gh/admin?x=mt_leak");
    vi.stubGlobal("fetch", async (url: string) => {
      if (String(url).includes("oauth2.googleapis.com")) {
        return new Response(JSON.stringify({ access_token: "ya29.test" }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: { code: 409 } }), { status: 409 });
    });
    const url = await googleSaveUrl({
      token: Buffer.from(new Uint8Array(16).fill(7)).toString("base64url"),
      holderName: "Ama Mensah",
      privateKey: new Uint8Array(32).fill(8),
      revocation: 0,
      title: "Night",
      venue: "Accra",
      startsAt: "2027-04-04T16:00:00.000Z",
      endsAt: "2027-04-04T18:00:00.000Z",
      eventId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1",
    });
    const claims = decodeJwt(url!.slice("https://pay.google.com/gp/v/save/".length));
    expect(claims.origins).toEqual(["https://tickets.example:8443"]);
    expect(JSON.stringify(claims)).not.toContain("mt_leak");
    expect(JSON.stringify(claims)).not.toContain("user:pass");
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
