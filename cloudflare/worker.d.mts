export function runMinute(env: Record<string, unknown>, nextWorker?: { fetch: (...args: unknown[]) => Promise<Response> }): Promise<void>;
export function handleWorkerFetch(
  request: Request,
  env: Record<string, unknown>,
  ctx: { waitUntil(p: Promise<unknown>): void; passThroughOnException(): void },
  deps?: {
    isolateCache?: {
      get(key: string, method?: string): Response | null;
      set(key: string, status: number, headers: Headers, body: ArrayBuffer): boolean;
      clear(): void;
      size(): number;
      bytes(): number;
    };
    edgeCache?: { match(req: Request): Promise<Response | undefined>; put(req: Request, res: Response): Promise<void> } | null;
    nextWorker?: { fetch(req: Request, env: Record<string, unknown>, ctx: unknown): Promise<Response> };
    fetchImpl?: typeof fetch;
  },
): Promise<Response>;
declare const worker: {
  fetch(request: Request, env: Record<string, unknown>, ctx: { waitUntil(p: Promise<unknown>): void; passThroughOnException(): void }): Promise<Response>;
  scheduled(event: unknown, env: Record<string, unknown>, ctx: { waitUntil(p: Promise<unknown>): void }): void;
};
export default worker;
