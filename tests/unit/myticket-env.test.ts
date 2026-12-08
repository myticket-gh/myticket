import { afterEach, describe, expect, it, vi } from "vitest";

import { POST as paystackPost } from "@/app/api/paystack/webhook/route";
import { GET as whatsappGet } from "@/app/api/whatsapp/webhook/route";
import {
  legacyProviderEnvNames,
  MYTICKET_META_APP_ID,
  readPaystackSecret,
  readPesowasEnv,
  readWhatsappSender,
} from "@/lib/env/myticket";

const LEGACY_SECRET = "sk_test_legacy_sentinel_value";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("My Ticket provider env names", () => {
  it("records My Ticket's Meta app id", () => {
    expect(MYTICKET_META_APP_ID).toBe("2324112311765572");
  });

  it("refuses a missing Paystack secret outside local", () => {
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    const read = readPaystackSecret();
    expect(read).toEqual({ state: "missing", error: "config_missing", status: 503 });
  });

  it("does not fall back to PAYSTACK_SECRET_KEY when only the old name is set", () => {
    vi.stubEnv("ENVIRONMENT", "production");
    vi.stubEnv("PAYSTACK_SECRET_KEY", LEGACY_SECRET);
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    const read = readPaystackSecret();
    expect(read.state).toBe("missing");
    if (read.state === "set") expect(read.value).not.toBe(LEGACY_SECRET);
  });

  it("warns with the old variable name and never the value, outside local", () => {
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("PAYSTACK_SECRET_KEY", LEGACY_SECRET);
    vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "EAAG" + "legacytoken");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const names = legacyProviderEnvNames();
    const logged = warn.mock.calls.flat().join(" ");
    expect(names).toEqual(expect.arrayContaining(["PAYSTACK_SECRET_KEY", "WHATSAPP_ACCESS_TOKEN"]));
    expect(logged).toContain("PAYSTACK_SECRET_KEY");
    expect(logged).toContain("WHATSAPP_ACCESS_TOKEN");
    expect(logged).not.toContain(LEGACY_SECRET);
    expect(logged).not.toContain("legacytoken");
  });

  it("keeps the local Paystack stub when the My Ticket secret is unset", () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    vi.stubEnv("PAYSTACK_SECRET_KEY", LEGACY_SECRET);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(readPaystackSecret()).toEqual({ state: "local_stub" });
    expect(warn).not.toHaveBeenCalled();
  });

  it("reads a transfer limit only from the MYTICKET_ name", () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("PAYSTACK_TRANSFER_MAX_PESOWAS", "111");
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_MAX_PESOWAS", "");
    expect(readPesowasEnv("MYTICKET_PAYSTACK_TRANSFER_MAX_PESOWAS")).toBeUndefined();
    expect(readPesowasEnv(["PAYSTACK", "TRANSFER_MAX_PESOWAS"].join("_"))).toBeUndefined();
    vi.stubEnv("MYTICKET_PAYSTACK_TRANSFER_MAX_PESOWAS", "4000000");
    expect(readPesowasEnv("MYTICKET_PAYSTACK_TRANSFER_MAX_PESOWAS")).toBe(4_000_000);
  });

  it("refuses WhatsApp sending outside local when only the old token is set", () => {
    vi.stubEnv("ENVIRONMENT", "production");
    vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "EAAG" + "legacytoken");
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "100000000000001");
    vi.stubEnv("MYTICKET_WHATSAPP_ACCESS_TOKEN", "");
    vi.stubEnv("MYTICKET_WHATSAPP_PHONE_NUMBER_ID", "");
    expect(readWhatsappSender()).toEqual({ state: "missing", error: "config_missing", status: 503 });
  });

  it("keeps the local WhatsApp send stub when the My Ticket names are unset", () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("MYTICKET_WHATSAPP_ACCESS_TOKEN", "");
    vi.stubEnv("MYTICKET_WHATSAPP_PHONE_NUMBER_ID", "");
    expect(readWhatsappSender()).toEqual({ state: "local_stub" });
  });
});

describe("money and messaging routes refuse a missing My Ticket secret outside local", () => {
  it("answers 503 config_missing from the Paystack webhook", async () => {
    vi.stubEnv("ENVIRONMENT", "staging");
    vi.stubEnv("PAYSTACK_SECRET_KEY", LEGACY_SECRET);
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    const res = await paystackPost(
      new Request("http://127.0.0.1/api/paystack/webhook", {
        method: "POST",
        body: "{}",
      }),
    );
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "config_missing" });
  });

  it("keeps today's local Paystack webhook refusal when the secret is unset", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("MYTICKET_PAYSTACK_SECRET_KEY", "");
    const res = await paystackPost(
      new Request("http://127.0.0.1/api/paystack/webhook", {
        method: "POST",
        body: "{}",
      }),
    );
    expect(res.status).toBe(401);
  });

  it("answers 503 config_missing from the WhatsApp verify handshake", async () => {
    vi.stubEnv("ENVIRONMENT", "production");
    vi.stubEnv("WHATSAPP_VERIFY_TOKEN", "old-verify");
    vi.stubEnv("MYTICKET_WHATSAPP_VERIFY_TOKEN", "");
    const url = "http://127.0.0.1/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=old-verify&hub.challenge=12345";
    const res = await whatsappGet(new Request(url));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "config_missing" });
  });

  it("still answers the local verify handshake when the My Ticket verify token is set", async () => {
    vi.stubEnv("ENVIRONMENT", "local");
    vi.stubEnv("MYTICKET_WHATSAPP_VERIFY_TOKEN", "verify-test-token");
    const url = "http://127.0.0.1/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=verify-test-token&hub.challenge=12345";
    const res = await whatsappGet(new Request(url));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("12345");
  });
});
