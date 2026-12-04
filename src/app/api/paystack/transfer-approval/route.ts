import { decideTransferApproval } from "@/lib/payments/transfer-approval";

/** Paystack calls this before a Transfer. 200 only for an exact scheduled match. */
export function POST(request: Request) {
  return decideTransferApproval(request);
}
