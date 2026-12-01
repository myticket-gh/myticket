import { createHash, timingSafeEqual } from "node:crypto";

/** Compare a bearer header to a secret without leaking the length. */
export function bearerMatches(authorization: string | null, secret: string | undefined): boolean {
  if (!secret) return false;
  const expected = createHash("sha256").update(`Bearer ${secret}`, "utf8").digest();
  const actual = createHash("sha256").update(authorization ?? "", "utf8").digest();
  return timingSafeEqual(expected, actual);
}
