export type OrderSnap = {
  orderId: string;
  reference: string;
  status: string;
  buyerName: string;
  email: string | null;
  phone: string | null;
  quantity: number;
  admitsCount: number;
  eventId: string;
  tierId: string;
  title: string;
  venue: string;
  startsAt: string | null;
  endsAt: string | null;
  fixedQr: boolean;
  tierName: string;
  slug: string;
};

export type IssuedTicket = {
  orderId: string;
  reference: string;
  seq: number;
  token: string;
  holderName: string;
  publicKey: string;
  privateKey: string;
  keyId: string;
  backupCode: string;
  revocation: number;
  fixedQr: boolean;
};

export type StoredTicket = {
  seq: number;
  token: string;
  holderName: string;
  publicKey: string;
  privateCiphertext: string;
  backupCiphertext: string;
  keyId: string;
  revocation: number;
  fixedQr: boolean;
  backupCodeHash: string;
};
