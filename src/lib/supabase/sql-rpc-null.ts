/** PostgREST JSON null for RPC args when generated types omit nullability. */
export function asSqlRpc<T>(value: T | null): T {
  return value as unknown as T;
}

export function asSqlRpcOptional<T>(value: T | null | undefined): T {
  return (value ?? null) as unknown as T;
}