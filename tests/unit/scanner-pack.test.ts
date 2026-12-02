import { describe, expect, it } from "vitest";

import { packFromRows, wipeDue } from "@/lib/scanner/pack";
import { createVaultKey, openVault, sealVault } from "@/lib/scanner/vault";

describe("gate pack", () => {
  it("keeps public ticket fields and the last 4 digits only", () => {
    const pack = packFromRows({
      eventId: "event-1",
      title: "Highlife Night",
      endsAt: "2027-03-20T23:00:00.000Z",
      tickets: [
        {
          public_token: "tok_public",
          public_key: "pub",
          revocation: 0,
          fixed_qr: false,
          holder_name: "Ama Mensah",
          tier_name: "General",
          voided_at: null,
          backup_code_hash: "hash",
          buyer_phone: "+233241110142",
          private_key: "do-not-pack",
          private_key_ciphertext: "cipher",
          backup_ciphertext: "backup-cipher",
          key_id: "wrapping-key",
        },
      ],
    });
    const dumped = JSON.stringify(pack);
    expect(dumped).not.toContain("do-not-pack");
    expect(dumped).not.toContain("cipher");
    expect(dumped).not.toContain("wrapping-key");
    expect(dumped).not.toContain("+233");
    expect(dumped).not.toContain("24111");
    expect(dumped).toContain("0142");
    expect(pack.tickets[0]?.publicKey).toBe("pub");
    expect(pack.tickets[0]?.holderName).toBe("Ama Mensah");
  });

  it("wipes 24 hours after the event ends", () => {
    expect(wipeDue("2026-12-02T20:00:00.000Z", Date.parse("2026-12-03T20:00:00.000Z"))).toBe(true);
    expect(wipeDue("2026-12-02T20:00:00.000Z", Date.parse("2026-12-03T19:00:00.000Z"))).toBe(false);
  });

  it("seals the pack with a key that cannot be exported", async () => {
    const key = await createVaultKey();
    await expect(crypto.subtle.exportKey("raw", key)).rejects.toThrow();
    const sealed = await sealVault(key, { eventId: "event-1" });
    await expect(openVault(key, sealed)).resolves.toEqual({ eventId: "event-1" });
  });
});
