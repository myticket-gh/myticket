import { importPKCS8, SignJWT } from "jose";

import { signWindow } from "./keys";

export type WalletTicket = {
  token: string;
  holderName: string;
  privateKey: Uint8Array;
  revocation: number;
  title: string;
  venue: string;
  startsAt: string | null;
  endsAt: string | null;
};

/** Apple Wallet stays off unless the owner sets the flag. The button also stays hidden until a signed pass exists. */
export function appleWalletEnabled(): boolean {
  return process.env.APPLE_WALLET_ENABLED === "true";
}

export function applePassReady(): boolean {
  return false;
}

export function applePassDocument(ticket: WalletTicket): Record<string, unknown> | null {
  if (!appleWalletEnabled()) return null;
  const token = tokenBytes(ticket.token);
  if (!token) return null;
  return {
    formatVersion: 1,
    passTypeIdentifier: process.env.APPLE_WALLET_PASS_TYPE_ID ?? "",
    teamIdentifier: process.env.APPLE_WALLET_TEAM_ID ?? "",
    serialNumber: ticket.token,
    description: ticket.title,
    organizationName: "My Ticket",
    sharingProhibited: true,
    barcodes: [
      {
        format: "PKBarcodeFormatQR",
        message: signWindow(ticket.privateKey, token, 0xffffffff, ticket.revocation),
        messageEncoding: "iso-8859-1",
      },
    ],
  };
}

export function googleWalletConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_WALLET_ISSUER_ID?.trim() &&
      process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL?.trim() &&
      process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY?.trim(),
  );
}

function multiDay(startsAt: string | null, endsAt: string | null): boolean {
  if (!startsAt || !endsAt) return false;
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return false;
  return end - start > 24 * 60 * 60 * 1000;
}

/** A real Save to Google Wallet link, or null when the owner has not set the issuer. */
export async function googleSaveUrl(ticket: WalletTicket): Promise<string | null> {
  if (!googleWalletConfigured() || multiDay(ticket.startsAt, ticket.endsAt)) return null;
  const issuer = process.env.GOOGLE_WALLET_ISSUER_ID!.trim();
  const email = process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL!.trim();
  const pem = process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY!.replaceAll("\\n", "\n");
  const token = tokenBytes(ticket.token);
  if (!token) return null;
  const key = await importPKCS8(pem, "RS256");
  const jwt = await new SignJWT({
    payload: {
      eventTicketObjects: [
        {
          id: `${issuer}.${ticket.token}`,
          classId: `${issuer}.myticket_event`,
          state: "ACTIVE",
          ticketHolderName: ticket.holderName,
          barcode: {
            type: "QR_CODE",
            value: signWindow(ticket.privateKey, token, 0xffffffff, ticket.revocation),
          },
        },
      ],
    },
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(email)
    .setAudience("google")
    .setIssuedAt()
    .sign(key);
  return `https://pay.google.com/gp/v/save/${jwt}`;
}

function tokenBytes(token: string): Uint8Array | null {
  try {
    const bytes = Uint8Array.from(Buffer.from(token, "base64url"));
    return bytes.length === 16 ? bytes : null;
  } catch {
    return null;
  }
}
