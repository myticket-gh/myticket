import type { PackTicket } from "./verify";

export type GatePack = {
  eventId: string;
  title: string;
  endsAt: string | null;
  tickets: PackTicket[];
};

function last4(phone: unknown): string {
  return String(phone ?? "").replace(/\D/g, "").slice(-4);
}

/** Public columns only. Extra secret fields on the row are dropped. */
export function packFromRows(input: {
  eventId: string;
  title: string;
  endsAt: string | null;
  tickets: Array<Record<string, unknown>>;
}): GatePack {
  return {
    eventId: input.eventId,
    title: input.title,
    endsAt: input.endsAt,
    tickets: input.tickets.map((row) => ({
      token: String(row.public_token ?? ""),
      publicKey: String(row.public_key ?? ""),
      revocation: Number(row.revocation ?? 0),
      fixedQr: row.fixed_qr === true,
      holderName: String(row.holder_name ?? ""),
      tierName: String(row.tier_name ?? "Ticket"),
      voided: row.voided_at != null,
      phoneLast4: last4(row.buyer_phone),
      backupCodeHash: String(row.backup_code_hash ?? ""),
      eventId: input.eventId,
    })),
  };
}

export function wipeDue(endsAt: string, nowMs: number): boolean {
  const end = Date.parse(endsAt);
  if (!Number.isFinite(end)) return true;
  return nowMs >= end + 24 * 60 * 60 * 1000;
}
