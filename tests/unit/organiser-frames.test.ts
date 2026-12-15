import fs from "node:fs";

import { describe, expect, it } from "vitest";

import {
  allInLine,
  assertGuestIsSafe,
  checkedInCsv,
  filterGuests,
  GUEST_CSV_HEADER,
  guestCsv,
  guestMeta,
  parseSalesStamp,
  SAMPLE_GUESTS,
  SAMPLE_TIERS,
  tierStatus,
} from "@/lib/organizer/frame-model";
import { notGoingLocal } from "@/lib/organizer/live-frames";

describe("organiser ticket and guest frames", () => {
  it("quotes the general admission all-in price from the fee table", () => {
    const general = SAMPLE_TIERS.find((tier) => tier.id === "ga");
    expect(general).toBeTruthy();
    if (!general) return;
    expect(allInLine(general)).toBe("Prices are what you get. Buyers see the all-in price: GA GH¢\u00a0271.80.");
  });

  it("keeps the approved list statuses even when one clock cannot explain them", () => {
    const now = new Date("2026-12-15T12:00:00.000Z");
    expect(SAMPLE_TIERS.map((tier) => tierStatus(tier, now))).toEqual(["ended", "on_sale", "on_sale", "hidden"]);
  });

  it("writes a guest CSV with three columns and no contact details", () => {
    const csv = guestCsv(SAMPLE_GUESTS);
    expect(csv.startsWith(`${GUEST_CSV_HEADER}\r\n`)).toBe(true);
    expect(csv).toContain("Efua Owusu,General Admission,No");
    expect(csv).toContain(`Abena K.,General Admission,"${checkedInCsv(SAMPLE_GUESTS[3]!)}"`);
    expect(csv.toLowerCase()).not.toMatch(/phone|email|backup|\+233|@/);
    for (const guest of SAMPLE_GUESTS) assertGuestIsSafe(guest);
    expect(guestMeta(SAMPLE_GUESTS[1]!)).toBe("1 × GA · coupon SUNSET20");
    expect(guestMeta(SAMPLE_GUESTS[5]!)).toBe("1 × Guest list (free) · not going");
  });

  it("refuses not-going for a paid guest and does not change that guest", () => {
    const before = SAMPLE_GUESTS[0]!;
    expect(before.pricePesewas).toBeGreaterThan(0);
    const result = notGoingLocal("e-highlife", before.id);
    expect(result).toEqual({ ok: false, error: "not_going_paid" });
    expect(filterGuests(SAMPLE_GUESTS, "going", true)).toHaveLength(SAMPLE_GUESTS.length);
    expect(before.notGoing).toBe(false);
  });

  it("parses the frame's sales date and time in Accra", () => {
    expect(parseSalesStamp("Fri 20 Nov", "9:00 AM", 2026)).toBe("2026-11-20T09:00:00.000Z");
    expect(parseSalesStamp("Sun 6 Dec", "11:59 PM", 2026)).toBe("2026-12-06T23:59:00.000Z");
    expect(parseSalesStamp("not a date", "9:00 AM", 2026)).toBeNull();
  });

  it("does not select buyer phone, email, or backup material in the guest list function", () => {
    const sql = fs.readFileSync("supabase/migrations/20261215180000_organiser_tickets_guests.sql", "utf8");
    const start = sql.indexOf("function public.organiser_guest_list");
    const end = sql.indexOf("comment on function public.organiser_guest_list");
    const body = sql.slice(start, end);
    const returns = body.slice(body.indexOf("returns table"), body.indexOf("language plpgsql"));
    expect(body).not.toMatch(/buyer_phone|buyer_email|backup_ciphertext|backup_code_hash|private_key/);
    expect(returns).not.toMatch(/public_token|buyer_phone|buyer_email|backup/);
    expect(body).toMatch(/holder_name/);
    expect(body).toMatch(/public_token = v_query/);
  });
});
