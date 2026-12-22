/** Organiser-facing copy for slice 013. No buyer phone or email. */
export function payoutReleaseCopy() {
  return {
    historyStatuses: ["Held", "Paid", "In review", "Recovered"] as const,
    failed: {
      heading: "Your payout didn't go through",
      alert: true,
      body: "We sent GH¢ 2,750.00 to MTN MoMo 024 ••• 0142 and it came back. Your money is safe: it's held again for you.",
      reason: "Wallet couldn't receive it",
      reference: "MT-PO-7Q2K",
    },
    debt: {
      owed: "GH¢ 6,000.00",
      payBackFee: "to confirm",
      whileYouOwe:
        "Sales on all your events are paused. New events, payout-account changes and limit raises are blocked.",
      salesPaused:
        'You owe GH¢ 6,000.00 from refunds after Kasa Collective Live. Buyers see "Sales paused" and can join the waitlist. Tickets already sold keep working.',
    },
    refund: {
      heading: "Refund in progress",
      body: 'GH¢ 9,000.00 came out of money we were releasing to you for an event that ended cleanly. The other GH¢ 6,000.00 is more than the GH¢ 2,000.00 you can owe us, so My Ticket checks it first. Those buyers see "Refund in progress". Ticket price only. Fees are non-refundable. Buyers are told the refund goes back within 14 working days after your refund is approved.',
    },
    sent: {
      amount: "GH¢ 2,750.00",
      reference: "MT-PO-7Q2K",
      subject: "Payout sent: GH¢ 2,750.00 for Accra Sunset Sessions",
    },
    buyerContact: false as const,
  };
}
