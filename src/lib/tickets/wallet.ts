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
  eventId?: string;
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

type ServiceAccount = { email: string; privateKey: string };

const readyClasses = new Set<string>();

export function resetGoogleWalletState(): void {
  readyClasses.clear();
}

function pem(value: string): string {
  return value.replaceAll("\\n", "\n").trim();
}

export function googleServiceAccount(): ServiceAccount | null {
  const jsonRaw = process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON?.trim();
  if (jsonRaw) {
    try {
      const parsed = JSON.parse(jsonRaw) as { client_email?: string; private_key?: string };
      const email = parsed.client_email?.trim() ?? "";
      const privateKey = parsed.private_key ? pem(parsed.private_key) : "";
      if (email && privateKey) return { email, privateKey };
    } catch {
      /* A broken JSON file falls through to the separate variables. */
    }
  }
  const email = process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL?.trim() ?? "";
  const privateKey = process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY ? pem(process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY) : "";
  if (email && privateKey) return { email, privateKey };
  return null;
}

export function googleWalletConfigured(): boolean {
  return Boolean(process.env.GOOGLE_WALLET_ISSUER_ID?.trim() && googleServiceAccount());
}

/** Scheme, host, and port only. Anything else is refused so the raw env value never reaches the JWT. */
function bareHttpsOrigin(raw: string | undefined): string | null {
  const value = raw?.trim() ?? "";
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username !== "" || url.password !== "") return null;
  if (url.pathname !== "/" && url.pathname !== "") return null;
  if (url.search !== "" || url.hash !== "") return null;
  return url.origin;
}

function walletOrigins(): string[] {
  const primary = bareHttpsOrigin(process.env.APP_ORIGIN) ?? "https://myticket.gh";
  const origins = [primary];
  const staging = bareHttpsOrigin(process.env.APP_STAGING_ORIGIN);
  if (staging && !origins.includes(staging)) origins.push(staging);
  return origins;
}

function multiDay(startsAt: string | null, endsAt: string | null): boolean {
  if (!startsAt || !endsAt) return false;
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return false;
  return end - start > 24 * 60 * 60 * 1000;
}

/** A real Save to Google Wallet link, or null when the issuer is not configured or the class cannot be created. */
export async function googleSaveUrl(ticket: WalletTicket): Promise<string | null> {
  if (!googleWalletConfigured() || multiDay(ticket.startsAt, ticket.endsAt)) return null;
  const account = googleServiceAccount();
  const issuer = process.env.GOOGLE_WALLET_ISSUER_ID?.trim() ?? "";
  const token = tokenBytes(ticket.token);
  if (!account || !issuer || !token) return null;
  const secret = Buffer.from(ticket.privateKey).toString("base64url");
  try {
    const access = await walletAccessToken(account);
    const className = await ensureEventTicketClass(ticket, issuer, access);
    const key = await importPKCS8(account.privateKey, "RS256");
    const jwt = await new SignJWT({
      typ: "savetowallet",
      origins: walletOrigins(),
      payload: {
        eventTicketObjects: [
          {
            id: `${issuer}.${ticket.token}`,
            classId: className,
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
      .setIssuer(account.email)
      .setAudience("google")
      .setIssuedAt()
      .setExpirationTime("24h")
      .sign(key);
    if (jwt.includes(secret)) return null;
    return `https://pay.google.com/gp/v/save/${jwt}`;
  } catch {
    return null;
  }
}

async function walletAccessToken(account: ServiceAccount): Promise<string> {
  const key = await importPKCS8(account.privateKey, "RS256");
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/wallet_object.issuer" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(account.email)
    .setSubject(account.email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!response.ok) throw new Error("wallet_token");
  const body = (await response.json()) as { access_token?: string };
  if (!body.access_token) throw new Error("wallet_token");
  return body.access_token;
}

async function ensureEventTicketClass(ticket: WalletTicket, issuer: string, access: string): Promise<string> {
  const suffix = (ticket.eventId || "event").replace(/[^A-Za-z0-9._-]/g, "").slice(0, 64) || "event";
  const id = `${issuer}.${suffix}`;
  if (readyClasses.has(id)) return id;
  const response = await fetch("https://walletobjects.googleapis.com/walletobjects/v1/eventTicketClass", {
    method: "POST",
    headers: { authorization: `Bearer ${access}`, "content-type": "application/json" },
    body: JSON.stringify({
      id,
      issuerName: "My Ticket",
      reviewStatus: "UNDER_REVIEW",
      eventName: { defaultValue: { language: "en-US", value: ticket.title } },
      venue: {
        name: { defaultValue: { language: "en-US", value: ticket.venue || "Venue on the ticket" } },
        address: { defaultValue: { language: "en-US", value: ticket.venue || "Venue on the ticket" } },
      },
    }),
  });
  if (!response.ok && response.status !== 409) throw new Error("wallet_class");
  readyClasses.add(id);
  return id;
}

function tokenBytes(token: string): Uint8Array | null {
  try {
    const bytes = Uint8Array.from(Buffer.from(token, "base64url"));
    return bytes.length === 16 ? bytes : null;
  } catch {
    return null;
  }
}
