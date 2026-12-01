const PREFIX_HINT =
  "MTN often starts 024, 025, 053, 054, 055, or 059. Telecel often starts 020 or 050. AT Money often starts 026, 027, 056, 057, or 023. This is only a hint — you still choose the network.";

export const PHONE_HINT = PREFIX_HINT;

export type Network = "mtn" | "telecel" | "at";

export function normalizeGhanaPhone(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, "");
  let national = digits;
  if (national.startsWith("+233")) national = national.slice(4);
  else if (national.startsWith("233")) national = national.slice(3);
  else if (national.startsWith("0")) national = national.slice(1);
  if (!/^[1-9]\d{8}$/.test(national)) return null;
  return `+233${national}`;
}

export function cedisToPesewas(input: string): number | null {
  const trimmed = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [cedis, fraction = ""] = trimmed.split(".");
  const pesewas = Number(cedis) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(pesewas)) return null;
  return pesewas;
}
