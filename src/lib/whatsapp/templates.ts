/** Names only. These are not submitted to Meta until the production domain exists (D-62). */
export const WHATSAPP_TEMPLATES = {
  consent: "wa_consent",
  help: "wa_help",
  stop: "wa_stop",
  start: "wa_start",
  review: "wa_review",
  waiting: "wa_momo_waiting",
  payLink: "wa_pay_link",
  ticketLink: "wa_ticket_link",
  freeTicket: "wa_free_ticket",
  soldOut: "wa_sold_out",
  salesOff: "wa_sales_off",
  rateLimit: "wa_rate_limit",
  notFound: "wa_not_found",
  coupon: "wa_coupon",
  couponRejected: "wa_coupon_rejected",
  network: "wa_network",
  date: "wa_date",
  holdEnding: "wa_hold_ending",
  declined: "wa_declined",
  timeout: "wa_timeout",
  insufficient: "wa_insufficient",
  ticketsResend: "wa_tickets_resend",
  dayOf: "wa_day_of",
  recovery: "wa_ticket_recovery",
} as const;

export const SUPPORT_CONTACT = "help@myticket.gh";
