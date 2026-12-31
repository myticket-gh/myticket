export function parseSentryDsn(dsn: string | null | undefined): { endpoint: string; authHeader: string } | null;
export function scrubServerUrl(rawUrl: string): string;
export function captureWorkerErrorToSentry(input: {
  dsn: string;
  environment?: string;
  request?: Request;
  error?: unknown;
  status?: number;
  fetchImpl?: typeof fetch;
}): Promise<boolean>;
