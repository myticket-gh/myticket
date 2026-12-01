/**
 * Buyer all-in price in pesewas (D-38, D-39, D-152).
 * The same rounding lives in private.quote_order_fees. Keep the golden tests in sync.
 */

export type FeeLine = {
  unitPricePesewas: number;
  quantity: number;
  admitsCount: number;
  /** 0–10000. 1000 = 10% off the unit price. */
  discountBps?: number;
  /** Pesewas off each unit after the percent, never below zero. */
  discountPesewas?: number;
};

export type FeeQuote = {
  ticketPesewas: number;
  bookingFeePesewas: number;
  subtotalPesewas: number;
  paymentFeePesewas: number;
  buyerTotalPesewas: number;
  free: boolean;
};

function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator / 2n) / denominator;
}

function assertWhole(name: string, value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${name} must be a whole number of pesewas`);
  }
}

/** round(6% of price), half up, in pesewas. */
export function bookingPercentPesewas(pricePesewas: number): number {
  assertWhole("price", pricePesewas);
  return Number(roundHalfUpDiv(BigInt(pricePesewas) * 6n, 100n));
}

/** Buyer total so a 1.95% payment fee still leaves the subtotal. */
export function grossUpPaymentFee(subtotalPesewas: number): number {
  assertWhole("subtotal", subtotalPesewas);
  if (subtotalPesewas === 0) return 0;
  return Number(roundHalfUpDiv(BigInt(subtotalPesewas) * 10_000n, 9_805n));
}

function discountedUnit(line: FeeLine): number {
  assertWhole("unitPricePesewas", line.unitPricePesewas);
  assertWhole("quantity", line.quantity);
  assertWhole("admitsCount", line.admitsCount);
  const bps = line.discountBps ?? 0;
  const fixed = line.discountPesewas ?? 0;
  assertWhole("discountBps", bps);
  assertWhole("discountPesewas", fixed);
  if (bps > 10_000) throw new Error("discount cannot exceed the ticket price");
  if (line.quantity < 1 || line.admitsCount < 1) throw new Error("quantity must be at least 1");

  const percentOff =
    bps === 0 ? 0 : Number(roundHalfUpDiv(BigInt(line.unitPricePesewas) * BigInt(bps), 10_000n));
  return Math.max(0, line.unitPricePesewas - percentOff - fixed);
}

export function quoteOrder(lines: FeeLine[]): FeeQuote {
  if (lines.length === 0) throw new Error("quote needs at least one line");

  let ticketPesewas = 0;
  let bookingFeePesewas = 0;

  for (const line of lines) {
    const unit = discountedUnit(line);
    ticketPesewas += unit * line.quantity;
    if (unit === 0) continue;
    const perTicket = bookingPercentPesewas(unit) + 150 * line.admitsCount;
    bookingFeePesewas += perTicket * line.quantity;
  }

  const subtotalPesewas = ticketPesewas + bookingFeePesewas;
  const buyerTotalPesewas = grossUpPaymentFee(subtotalPesewas);

  return {
    ticketPesewas,
    bookingFeePesewas,
    subtotalPesewas,
    paymentFeePesewas: buyerTotalPesewas - subtotalPesewas,
    buyerTotalPesewas,
    free: buyerTotalPesewas === 0,
  };
}

export function formatCedis(pesewas: number): string {
  if (!Number.isSafeInteger(pesewas)) throw new Error("pesewas must be a whole number");
  const sign = pesewas < 0 ? "-" : "";
  const abs = Math.abs(pesewas);
  const cedis = Math.floor(abs / 100);
  const rest = (abs % 100).toString().padStart(2, "0");
  const grouped = cedis.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}GH¢\u00a0${grouped}.${rest}`;
}
