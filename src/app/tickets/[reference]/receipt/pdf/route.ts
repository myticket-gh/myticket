import { NextResponse } from "next/server";

import { loadReceipt } from "@/lib/tickets/my-tickets-server";
import { receiptPdfBytes } from "@/lib/tickets/receipt-pdf";

export async function GET(request: Request, context: { params: Promise<{ reference: string }> }) {
  const { reference } = await context.params;
  const view = await loadReceipt(reference);
  if (view === "signin") {
    const next = new URL("/auth/sign-in", request.url);
    next.searchParams.set("returnTo", `/tickets/${reference}/receipt/pdf`);
    return NextResponse.redirect(next);
  }
  if (!view) return new NextResponse("Not found", { status: 404 });
  const bytes = receiptPdfBytes(view);
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="receipt.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
