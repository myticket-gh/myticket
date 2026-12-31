export const PRIVATE_NO_STORE: string;
export const DEFAULT_ISOLATE_TTL_MS: number;
export const DEFAULT_MAX_ENTRIES: number;
export const DEFAULT_MAX_TOTAL_BYTES: number;
export const DEFAULT_MAX_ENTRY_BYTES: number;
export function hasAuthCookieHeader(cookieHeader: string | null): boolean;
export function isWorkerCacheableRequest(request: Request): boolean;
export function buildVaryKey(request: Request): string;
export function buildEdgeCacheKey(request: Request): Request;
export function isResponseCacheable(response: Response): boolean;
export function enforceNoStoreOnError(response: Response): Response;
export function createIsolateResponseCache(options?: {
  ttlMs?: number;
  maxEntries?: number;
  maxTotalBytes?: number;
  maxEntryBytes?: number;
}): {
  get(key: string, method?: string): Response | null;
  set(key: string, status: number, headers: Headers, body: ArrayBuffer): boolean;
  clear(): void;
  size(): number;
  bytes(): number;
};
export function isHtmlNavigationRequest(request: Request): boolean;
export function shouldUseBrandedErrorFallback(request: Request, response: Response | null): boolean;
export function buildBrandedErrorResponse(status?: number, method?: string): Response;
