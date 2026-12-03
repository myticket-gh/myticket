import { describe, expect, it } from "vitest";

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import * as refundCopy from "@/lib/payments/refund-copy";
import {
  MOMO_REFUND_APPROVED_MESSAGE,
  MOMO_REFUND_IN_PROGRESS_MESSAGE,
} from "@/lib/payments/refund-copy";

describe("refund copy (D-169)", () => {
  it("uses canonical approved-refund MoMo promise", () => {
    expect(MOMO_REFUND_APPROVED_MESSAGE).toBe(
      "We've approved your refund. It will go back to the Mobile Money wallet you paid with, within 14 working days.",
    );
    expect(MOMO_REFUND_APPROVED_MESSAGE).not.toMatch(/3-5|1–5|1-5/);
  });

  it("uses tk7 in-progress timing without Paystack network headline", () => {
    expect(MOMO_REFUND_IN_PROGRESS_MESSAGE).toContain("14 working days");
    expect(MOMO_REFUND_IN_PROGRESS_MESSAGE).not.toMatch(/3-5/);
  });

  it("uses the 14 working day line for a cancelled event and never a card date", () => {
    const text = (refundCopy as Record<string, string>).EVENT_CANCELLED_BUYER_MESSAGE ?? "";
    expect(text).toContain("14 working days");
    expect(text).toContain("Fees are non-refundable");
    expect(text).not.toMatch(/1-5 working days/);
    expect(text.toLowerCase()).not.toContain("card");
  });

  it("does not tell buyers a refund takes 1-5 working days", () => {
    const root = path.join(process.cwd(), "src");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
      }
    };
    walk(root);
    const banned = ["1-5 working days", "1–5 working days", "Refunds come out of your payouts"];
    const hits = files.filter((file) => {
      const source = readFileSync(file, "utf8");
      return banned.some((phrase) => source.includes(phrase));
    });
    expect(hits).toEqual([]);
  });

  it("promises 14 working days for a date-change refund and never a payout or card date", () => {
    const text = (refundCopy as Record<string, string>).DATE_CHANGE_BUYER_MESSAGE ?? "";
    expect(text).toContain("within 14 working days");
    expect(text).toContain("Fees are non-refundable");
    expect(text).not.toMatch(/1-5|1–5/);
    expect(text.toLowerCase()).not.toContain("card");
    expect(text.toLowerCase()).not.toContain("payout");
  });

  it("describes a date change as one refund for the shares chosen together", () => {
    const spec = readFileSync(path.join(process.cwd(), "docs/SPEC.md"), "utf8");
    const row = spec.split("\n").find((line) => line.includes("**Event date changes**")) ?? "";
    expect(row).not.toContain("One refund per ticket");
    expect(row).toContain("sum of their shares");
  });
});