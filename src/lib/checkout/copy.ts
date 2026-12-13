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
  paystack_missing: "Payments aren't working right now. Nothing was charged. Try again in a moment.",
  config_missing: "Payments are not configured yet, so this payment can't be sent.",
  amount_mismatch: "The payment amount didn't match the order. No ticket was issued.",
  not_found: "We couldn't find that.",
  not_active: "This code isn't working right now.",
  bad_channel: "Choose Mobile Money or card.",
  use_free_claim:
    "This code covers the full price, so there's nothing to pay here. Start again without the code to pay for a ticket.",
  rate_limit: "Too many attempts. Wait a few minutes and try again.",
};

export const EXTEND_COPY = {
  not_active: "Your tickets are no longer held.",
  not_yet: "You can add more time in the last 2 minutes.",
  already_extended: "You've already added 5 minutes once.",
} as const;

/** Frame s04c. The coupon route returns a code and a total, not a description of the discount. */
export function couponAppliedLine(code: string, effect?: string | null): string {
  const clean = effect?.trim();
  return clean ? `${code} applied: ${clean}` : `${code} applied.`;
}

/** Frame s04d. Other coupon errors stay as checkoutMessage wrote them. */
export function couponProblemLine(code: string, error: string): string {
  if (error === CHECKOUT_COPY.wrong) return "We can't find that code. Check the spelling.";
  if (error === CHECKOUT_COPY.expired) return `${code} has expired.`;
  if (error === CHECKOUT_COPY.used_up) return `${code} has been used up.`;
  return error;
}

export function extendMessage(code: string | undefined): string {
  switch (code) {
    case "not_active":
    case "not_yet":
    case "already_extended":
      return EXTEND_COPY[code];
    default:
      return "Something went wrong. Try again in a moment.";
  }
}

export const PAY_COPY = {
  holdEnded: "Your tickets are no longer held",
  holdEndedTitle: "Your hold ended",
  holdEndedBody:
    "The tickets went back on sale and may still be available. No money has been taken so far. If a payment still comes through, you get your ticket, or the ticket price back if it has sold out. Fees aren't refunded.",
  startAgain: "Start again",
  notCharged: "Nothing was charged.",
  backToEvent: "Back to event",
  couponAsk: "Have a coupon?",
  couponApply: "Apply coupon",
  couponLabel: "Coupon code",
  totalAfterCode: "Total after code",
  cardHelp: "Opens Paystack's secure card window",
  sending: "Sending prompt…",
  opening: "Opening Paystack…",
  keepOpen: "Keep this page open",
  promptOpen: "A payment prompt is already open on your phone",
  keepWaiting: "OK, keep waiting",
  stillHeard:
    "We haven't heard back yet. If you approved, your ticket will appear here. If you didn't, no money was taken.",
  checkStatus: "Check payment status",
  holdAlsoEnded: "Your tickets are no longer held. If the payment goes through and tickets are left, you still get them.",
  tryAgain: "Try again",
  payByCard: "Pay by card instead",
  sendPrompt: "Send a new prompt",
  payWithMomo: "Pay with MoMo",
  getFree: "Get free ticket",
  loading: "Loading…",
  checking: "Checking your payment",
  checkingSoon: "This usually takes a moment.",
  stillCard: "Still checking. If you left Paystack's page before paying, no money was taken.",
  checkAgain: "Check again",
  backEvent: "Back to the event",
  networkDown: "We couldn't reach My Ticket. Nothing was charged.",
  declined: "That payment was not approved. Nothing was charged.",
  timedOut: "The prompt timed out. Nothing was charged.",
  offlinePrompt: "Look for the payment prompt on your phone and approve it.",
  otpLabel: "Approval code",
  otpHelp: "Your network asked for a code before the PIN.",
  otherWay: "Pay another way",
  cardFailed: "The card payment did not go through. Nothing was charged.",
  waitlist: "A ticket is being held for you. Pay within this hour.",
  waitlistEnded: "This offer has ended.",
  momoApprove: "Approve the prompt on your phone, or follow these steps.",
  otherNetwork: "Look for the payment prompt on your phone and enter your PIN.",
  salesHeldTitle: "Sales are on hold for now",
  salesHeldBody:
    "My Ticket has paused new sales for this event while we check something. You haven't been charged. Tickets already bought are still valid.",
  ticketHelp: "Your ticket is sent by email. Included in the price.",
  sameAsPhone: "same as phone",
  payWithMomoHead: "Pay with Mobile Money",
  payByCardTitle: "Pay by card",
  totalAllIn: "Total, all-in",
  whatsIncluded: "What's included",
  feesNote: "Fees are non-refundable. If the event is cancelled, you get the ticket price back.",
  secured: "Secured by Paystack",
  useCoupon: "Use coupon",
  tryAnother: "Try another code",
  payWithout: "Pay without a coupon",
  holdLeftTitle: "2 minutes left",
  holdLeftBody: "Your tickets are held. Need more time? You can add 5 minutes once.",
  addFive: "Add 5 minutes",
  keepGoing: "Keep going",
  checkPhone: "Check your phone",
  stubNote: "This is a test payment on this computer. No money moves.",
  stubButton: "Mark test payment successful",
  cardClosed: "The card payment could not be opened. No charge was started.",
  offlineConfirm: "You're offline",
  offlineBody: "Open this link once while you have internet. After that, the ticket stays on this phone.",
  missingConfirm: "We could not find that payment",
  missingBody: "Check the link from your checkout page.",
} as const;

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
