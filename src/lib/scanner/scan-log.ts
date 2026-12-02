import type { BackupLock } from "./backup";

export type StoredScan = {
  token: string;
  scannedAt: string;
  admitted: boolean;
  clientScanId?: string;
  method?: "qr" | "backup" | "name";
  qr?: string;
  backupCode?: string;
  reason?: string;
  /** True once the server has answered for this scan. A network failure leaves this unset so the scan stays queued. */
  synced?: boolean;
};

export type ScanLog = {
  rememberScan(scan: StoredScan): Promise<void>;
  prior(token: string): Promise<StoredScan | null>;
  rememberLock(lock: BackupLock): Promise<void>;
  lock(): Promise<BackupLock>;
};

const emptyLock: BackupLock = { wrong: 0, lockedUntil: null };

/** Test and memory adapter. The map is the storage, so a new log sees old scans. */
export function openScanLog(backing: Map<string, unknown>): ScanLog {
  return {
    async rememberScan(scan) {
      const scans = (backing.get("scans") as StoredScan[] | undefined) ?? [];
      backing.set("scans", [...scans, scan]);
    },
    async prior(token) {
      const scans = (backing.get("scans") as StoredScan[] | undefined) ?? [];
      return scans.find((scan) => scan.token === token && scan.admitted) ?? null;
    },
    async rememberLock(lock) {
      backing.set("lock", lock);
    },
    async lock() {
      return (backing.get("lock") as BackupLock | undefined) ?? emptyLock;
    },
  };
}

function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("myticket-gate", 1);
    open.onupgradeneeded = () => {
      if (!open.result.objectStoreNames.contains("kv")) open.result.createObjectStore("kv");
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("kv", mode);
      const request = run(tx.objectStore("kv"));
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    };
  });
}

function idbGet<T>(key: string): Promise<T | undefined> {
  return withStore("readonly", (store) => store.get(key) as IDBRequest<T | undefined>);
}

function idbSet(key: string, value: unknown): Promise<void> {
  return withStore("readwrite", (store) => store.put(value, key)).then(() => undefined);
}

/** Phone storage. Survives a reload, including the backup lock and admitted scans. */
export function openBrowserScanLog(): ScanLog {
  return {
    async rememberScan(scan) {
      const scans = (await idbGet<StoredScan[]>("scans")) ?? [];
      await idbSet("scans", [...scans, scan]);
    },
    async prior(token) {
      const scans = (await idbGet<StoredScan[]>("scans")) ?? [];
      return scans.find((scan) => scan.token === token && scan.admitted) ?? null;
    },
    async rememberLock(lock) {
      await idbSet("lock", lock);
    },
    async lock() {
      return (await idbGet<BackupLock>("lock")) ?? emptyLock;
    },
  };
}

export async function saveStoredScans(scans: StoredScan[]): Promise<void> {
  await idbSet("scans", scans);
}

export async function saveGateSecret(key: string, value: unknown): Promise<void> {
  await idbSet(key, value);
}

export async function readGateSecret<T>(key: string): Promise<T | undefined> {
  return idbGet<T>(key);
}

export async function wipeGateStorage(): Promise<void> {
  await idbSet("scans", []);
  await idbSet("lock", emptyLock);
  await idbSet("device", null);
  await idbSet("vaultKey", null);
  await idbSet("sealed", null);
}
