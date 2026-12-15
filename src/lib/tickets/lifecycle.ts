/** Scan and transfer gates. The database enforces the same rules in
 * `20261215120000_ticket_refund_and_transfer_guards.sql`.
 * A refund sets `tickets.voided_at`. Offline packs then mark the ticket void.
 */

export type TicketUse = {
  voided: boolean;
  refunded: boolean;
  admittedScans: number;
};

export type ScanDecision = "admit" | "already" | "void" | "refunded";
export type TransferDecision = "allow" | "already_used" | "not_valid";

export function scanDecision(use: TicketUse): ScanDecision {
  if (use.refunded) return "refunded";
  if (use.voided) return "void";
  if (use.admittedScans > 0) return "already";
  return "admit";
}

export function transferDecision(use: TicketUse): TransferDecision {
  if (use.refunded || use.voided) return "not_valid";
  if (use.admittedScans > 0) return "already_used";
  return "allow";
}
