/** Buyer-facing sentences. Never show a raw error code. */
export const CHECKOUT_COPY: Record<string, string> = {
  sold_out: "Those tickets just sold out. Pick another type if one is still open.",
  sales_cap: "Sales are paused. This host has reached their limit for now.",
  sales_held: "New tickets aren't on sale for this event right now. A ticket you already have is still valid.",
  organizer_debt: "Tickets aren't on sale right now.",
  not_on_sale: "Tickets aren't on sale for this event.",
  too_many_people: "One order can admit at most 10 people. A Crew of 4 counts as 4.",
  hold_expired: "That hold has ended. Choose the tickets again.",
  bad_name: "Add the name that should be on the ticket. Up to 60 characters.",
  bad_phone: "Enter a Ghana mobile number, like 024 000 0000.",
  bad_email: "Enter an email address so we know where to send the ticket later.",
  wrong: "That coupon isn't valid for this event.",
  expired: "That coupon has expired.",
  used_up: "That coupon has been used up.",
  phone_limit: "This phone already has the maximum of 10 tickets for this event.",
  allowance: "Free tickets for this event are used up until the host adds a pack.",
  not_free: "This ticket isn't free. Use checkout to pay.",
  idempotency_conflict: "That checkout was already used for a different phone. Start again.",
  needs_payout: "Paid events need Get paid before they can go live. Free events can publish now.",
  turnstile: "The bot check didn't pass. Try again.",
  paystack_missing: "Paystack test keys aren't set yet, so this payment can't be sent.",
  config_missing: "Payments are not configured yet, so this payment can't be sent.",
  amount_mismatch: "The payment amount didn't match the order. No ticket was issued.",
  not_found: "We couldn't find that.",
};

export const REFUND_RULE =
  "If this event is cancelled you get the ticket price back. Fees are not refunded.";

export const NO_MONEY_YET = "No money has been taken so far.";

export const LATE_REFUND =
  "This payment arrived after the tickets sold out. We're refunding the ticket price. Fees are not refunded. It will go back to the Mobile Money wallet you paid with, within 14 working days.";

export const DUPLICATE_REFUND =
  "This was a second charge for a ticket you already have. We're refunding the full amount, including fees, within 14 working days.";

export function checkoutMessage(code: string | undefined): string {
  if (!code) return "Something went wrong. Try again in a moment.";
  return CHECKOUT_COPY[code] ?? "Something went wrong. Try again in a moment.";
}
