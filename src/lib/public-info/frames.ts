export const PUBLIC_INFO_IDS = ["lg1", "lg2", "lg3", "ck1", "hp1", "fq1", "pr1", "ct1", "ct2", "gs1", "rp2"] as const;

export type PublicInfoId = (typeof PUBLIC_INFO_IDS)[number];

export function isPublicInfoId(state: string): state is PublicInfoId {
  return (PUBLIC_INFO_IDS as readonly string[]).includes(state);
}
