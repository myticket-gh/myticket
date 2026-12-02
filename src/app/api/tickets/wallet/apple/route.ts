import { NextResponse } from "next/server";

import { applePassReady, appleWalletEnabled } from "@/lib/tickets/wallet";

/** Hidden unless a signed pass can actually be downloaded. This slice does not sign one. */
export async function GET() {
  if (!appleWalletEnabled() || !applePassReady()) {
    return NextResponse.json({ found: false }, { status: 404 });
  }
  return NextResponse.json({ found: false }, { status: 404 });
}
