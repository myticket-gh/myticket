import { describe, expect, it } from "vitest";

import { SALES_PAUSED_TEXT, takeTurn, type WaSession } from "@/lib/whatsapp/turn";

const session: WaSession = {
  phone: "233244000000",
  optedIn: true,
  stopped: false,
  step: "name",
  tierId: "t-paused",
  quantity: 1,
};

describe("sales paused WhatsApp reply", () => {
  it("says sales are paused and offers no waitlist button", async () => {
    const result = await takeTurn(session, { phone: session.phone, text: "Ama Mensah" }, {
      async events() {
        return [];
      },
      async eventByCode() {
        return null;
      },
      quote() {
        return { buyerTotalPesewas: 10964, free: false };
      },
      async hold() {
        return { ok: false, error: "sales_cap" };
      },
      async pay() {
        return { ok: false };
      },
      async markLocal() {
        return { ok: false };
      },
    });
    expect(result.replies[0]).toBe(SALES_PAUSED_TEXT);
    expect(result.messages[0]?.buttons).toBeUndefined();
    expect(result.replies.join(" ")).not.toMatch(/join the waitlist/i);
  });
});
