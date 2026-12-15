import { describe, expect, it } from "vitest";

import { friendFirstName, parseTransferContact, sentBody, sampleTransfer } from "@/lib/tickets/transfers";

describe("transfer contact", () => {
  it("accepts an email and a phone, and refuses the rest", () => {
    expect(parseTransferContact(" Kofi.Darko@gmail.com ")).toEqual({ email: "kofi.darko@gmail.com", phone: null });
    expect(parseTransferContact("+233 24 111 0000")).toEqual({ email: null, phone: "241110000" });
    expect(parseTransferContact("not a contact")).toBeNull();
    expect(parseTransferContact("")).toBeNull();
  });

  it("derives the framed first name", () => {
    expect(friendFirstName("kofi.darko@gmail.com")).toBe("Kofi");
    expect(friendFirstName("")).toBe("Your friend");
  });

  it("does not say a message was sent on a live screen", () => {
    const preview = sampleTransfer("sent", false);
    const live = sampleTransfer("sent", true);
    expect(sentBody(preview)).toContain("We emailed");
    expect(sentBody(live)).not.toContain("We emailed");
    expect(sentBody(live)).toContain("were not sent");
  });
});
