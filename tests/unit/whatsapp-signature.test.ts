import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import { whatsappSignatureOk } from "@/lib/whatsapp/signature";

const secret = "test-app-secret";
const body = '{"object":"whatsapp_business_account"}';

function sign(value: string, key = secret): string {
  return `sha256=${createHmac("sha256", key).update(value).digest("hex")}`;
}

describe("whatsapp signature", () => {
  it("accepts the raw-body HMAC and rejects a forged or missing signature", async () => {
    expect(await whatsappSignatureOk(body, sign(body), secret)).toBe(true);
    expect(await whatsappSignatureOk(body, sign(body, "other"), secret)).toBe(false);
    expect(await whatsappSignatureOk(body + " ", sign(body), secret)).toBe(false);
    expect(await whatsappSignatureOk(body, null, secret)).toBe(false);
    expect(await whatsappSignatureOk(body, sign(body), undefined)).toBe(false);
  });
});
