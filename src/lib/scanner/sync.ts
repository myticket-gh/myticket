export type UploadedScan = {
  clientScanId: string;
  token: string;
  method: "qr" | "backup" | "name";
  admitted: boolean;
  scannedAt: string;
  receiveSeq?: number;
};

export function resolveAdmissions(scans: UploadedScan[]): {
  winnerId: string | null;
  flagged: string[];
  rows: UploadedScan[];
  countsAsQr: boolean;
} {
  const rows: UploadedScan[] = [];
  const seen = new Set<string>();
  for (const scan of scans) {
    if (seen.has(scan.clientScanId)) continue;
    seen.add(scan.clientScanId);
    rows.push(scan);
  }
  const contenders = rows
    .filter((scan) => scan.admitted)
    .sort((left, right) => left.scannedAt.localeCompare(right.scannedAt));
  const winner = contenders[0] ?? null;
  return {
    winnerId: winner?.clientScanId ?? null,
    flagged: contenders.slice(1).map((scan) => scan.clientScanId),
    rows,
    countsAsQr: winner?.method === "qr",
  };
}
