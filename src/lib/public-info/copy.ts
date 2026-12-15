export type LegalSection = { id: string; title: string; body: string };

const fee = "GH¢\u00a01.50";
const price = "GH¢\u00a0250.00";
const buyer = "GH¢\u00a0271.80";
const pack = {
  a: "GH¢\u00a00.50",
  b: "GH¢\u00a025.50",
  c: "GH¢\u00a050.99",
  d: "GH¢\u00a076.49",
  e: "GH¢\u00a0127.49",
};
const cap = "GH¢\u00a03,000.00";

export const terms: LegalSection[] = [
  {
    id: "who",
    title: "1. Who we are",
    body: "My Ticket sells tickets for events run by independent organisers in Ghana. The organiser runs the event; we run the ticketing.",
  },
  {
    id: "buying",
    title: "2. Buying tickets",
    body: `Prices are shown all-in from the event page. The booking fee (6% + ${fee}, includes email and WhatsApp delivery) and the Payment fee (1.95%) are non-refundable.`,
  },
  {
    id: "ticket",
    title: "3. Your ticket",
    body: "Each ticket has a live QR that changes, plus a backup code. You can transfer a ticket to a friend for free up to 1 hour before the event. Reselling for profit isn't allowed.",
  },
  {
    id: "organisers",
    title: "4. Organisers",
    body: "Organisers must verify with a Ghana Card and a MoMo account in their own name. New organisers have sales limits.",
  },
];

export const privacy: LegalSection[] = [
  {
    id: "collect",
    title: "What we collect",
    body: "Your name, email, phone, the tickets you buy, and payment status from Paystack. We never see your full card number or MoMo PIN.",
  },
  {
    id: "why",
    title: "Why",
    body: "To send your tickets by email and WhatsApp, let you in at the gate, handle refunds, and stop fraud.",
  },
  {
    id: "share",
    title: "Who we share with",
    body: "The organiser of the event you attend (name and ticket type), Paystack for payments, and our email and WhatsApp providers. Event text and posters are checked automatically for harmful content by OpenAI, in the United States.",
  },
  {
    id: "rights",
    title: "Your rights",
    body: 'Under the Data Protection Act, 2012 (Act 843) you can ask to see, correct or delete your data. Use "Delete my data" in Settings or email privacy@myticket.gh.',
  },
];

export const refunds: LegalSection[] = [
  {
    id: "cancelled",
    title: "Event cancelled",
    body: "You get the ticket price back to the same Mobile Money wallet or card you paid with. Mobile Money refunds go back within 14 working days to the wallet you paid with. Card refunds go back to the card you paid with.",
  },
  {
    id: "fees",
    title: "Fees",
    body: "The Booking fee and the Payment fee are never refunded, in any case, as shown at checkout.",
  },
  {
    id: "cant",
    title: "Can't go?",
    body: "Tickets aren't refunded if you change your mind. Transfer it to a friend for free, up to 1 hour before the event.",
  },
  {
    id: "postponed",
    title: "Event postponed",
    body: "You choose: keep your ticket for the new date, or get the ticket price back if you ask within 14 days of the date change. Fees are non-refundable. If you do nothing, your ticket works on the new date.",
  },
  {
    id: "late",
    title: "Late or double payments",
    body: "If a MoMo approval arrives after your hold ends, you get your ticket if there are still tickets, or the ticket price back automatically if not. If you're charged twice for the same order, the whole second charge comes back automatically, fees included. Otherwise fees are non-refundable.",
  },
  {
    id: "featured",
    title: "Featured (organisers)",
    body: "If a Featured slot is refused, isn't checked before its day starts, is removed by us, or the event is cancelled, you get the Featured price back for the days that didn't run. The Payment fee is non-refundable.",
  },
];

export const cookies: LegalSection[] = [
  {
    id: "use",
    title: "What we use",
    body: "Only what the site needs: keeping you signed in, saving your tickets for offline use, and remembering your city.",
  },
  {
    id: "analytics",
    title: "Analytics",
    body: "We count page visits without names, emails or phone numbers, and only if you allow it.",
  },
  {
    id: "ads",
    title: "No ad tracking",
    body: "We don't use advertising cookies or sell your data.",
  },
  {
    id: "choice",
    title: "Your choice",
    body: "Change your choice any time under Settings, or clear your browser data. Saved tickets need offline storage to work at the gate.",
  },
];

export const pricingCopy = {
  price,
  buyer,
  you: price,
  fee,
  pack,
  cap,
};

export const buyerFaqs = [
  {
    q: "How do I get my ticket?",
    a: "By email and WhatsApp straight after you pay. It also stays in My tickets and works offline once opened.",
    open: true,
  },
  {
    q: "Can I get a refund?",
    a: "If the event is cancelled, you get the ticket price back to the same Mobile Money wallet or card you paid with. Mobile Money refunds go back within 14 working days to the wallet you paid with. Card refunds go back to the card you paid with. Fees are never refunded. You can't get a refund if you simply change your mind — transfer your ticket to a friend instead.",
    open: true,
  },
  {
    q: "What if the date changes?",
    a: "You can keep the ticket for the new date, or ask for the ticket price back within 14 days of the change. Fees are not refunded.",
    open: false,
  },
  {
    q: "Can I send my ticket to a friend?",
    a: "Yes. Transfer it for free up to 1 hour before the event. Reselling for profit isn't allowed.",
    open: false,
  },
  {
    q: "I lost my ticket email",
    a: "Open My tickets, or use Find my tickets with the same email or WhatsApp number you paid with.",
    open: false,
  },
  {
    q: "Why is the price higher at checkout?",
    a: `The ticket price is shown with the booking fee (6% + ${fee}) and the 1.95% payment fee. The organiser still receives the full ticket price.`,
    open: false,
  },
];

export const organiserFaqs = [
  {
    q: "When do I get paid?",
    a: "Payouts go out 72 hours after your event ends, to the MoMo account in your name.",
    open: false,
  },
  {
    q: "What do buyers pay?",
    a: `Buyers pay 6% + ${fee} per ticket, plus the 1.95% payment fee. You keep the full ticket price.`,
    open: false,
  },
];

export const gateFaqs = [
  {
    q: "Does the scanner need the internet?",
    a: "Staff open their link once online to download the guest list, then scan with no internet.",
    open: false,
  },
  {
    q: "What if there is no QR?",
    a: "Type the backup code or find the guest by name.",
    open: false,
  },
];
