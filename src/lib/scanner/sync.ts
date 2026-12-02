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
    .sort((left, right) => {
      const byTime = left.scannedAt.localeCompare(right.scannedAt);
      if (byTime !== 0) return byTime;
      if (left.receiveSeq == null && right.receiveSeq == null) return 0;
      if (left.receiveSeq == null) return 1;
      if (right.receiveSeq == null) return -1;
      return left.receiveSeq - right.receiveSeq;
    });
  const winner = contenders[0] ?? null;
  return {
    winnerId: winner?.clientScanId ?? null,
    flagged: contenders.slice(1).map((scan) => scan.clientScanId),
    rows,
    countsAsQr: winner?.method === "qr",
  };
}
