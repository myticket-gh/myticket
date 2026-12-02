export type StoredTicketPayment = {
  outcome: string | null;
  result: string | null;
  buyerTotalPesewas: number | null;
  paymentStatus?: string;
  title?: string;
  buyerName?: string;
  slug?: string;
};

function paymentKey(reference: string): string {
  return `myticket-payment:${reference}`;
}

function normalize(value: unknown): StoredTicketPayment | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<StoredTicketPayment>;
  return {
    outcome: typeof row.outcome === "string" ? row.outcome : null,
    result: typeof row.result === "string" ? row.result : null,
    buyerTotalPesewas: typeof row.buyerTotalPesewas === "number" ? row.buyerTotalPesewas : null,
    paymentStatus: typeof row.paymentStatus === "string" ? row.paymentStatus : undefined,
    title: typeof row.title === "string" ? row.title : undefined,
    buyerName: typeof row.buyerName === "string" ? row.buyerName : undefined,
    slug: typeof row.slug === "string" ? row.slug : undefined,
  };
}

/** Remember the checkout result on the device. The service worker is not registered yet when status is first fetched. */
export function rememberTicketPayment(reference: string, payment: StoredTicketPayment): void {
  try {
    localStorage.setItem(paymentKey(reference), JSON.stringify(payment));
    const passKey = `myticket-pass:${reference}`;
    const raw = localStorage.getItem(passKey);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { payment?: StoredTicketPayment };
    if (!parsed || typeof parsed !== "object") return;
    parsed.payment = payment;
    localStorage.setItem(passKey, JSON.stringify(parsed));
  } catch {
    /* Private mode still shows the live page. */
  }
}

export function readTicketPayment(reference: string): StoredTicketPayment | null {
  try {
    const direct = localStorage.getItem(paymentKey(reference));
    if (direct) return normalize(JSON.parse(direct));
    const pass = localStorage.getItem(`myticket-pass:${reference}`);
    if (!pass) return null;
    const parsed = JSON.parse(pass) as { payment?: unknown };
    return normalize(parsed.payment);
  } catch {
    return null;
  }
}
