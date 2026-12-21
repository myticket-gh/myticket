"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { judgeBackup, noteWrongBackup, type BackupLock } from "@/lib/scanner/backup";
import { findGuests } from "@/lib/scanner/lookup";
import { wipeDue, type GatePack } from "@/lib/scanner/pack";
import { openBrowserScanLog, readGateSecret, saveGateSecret, saveStoredScans, wipeGateStorage, type StoredScan } from "@/lib/scanner/scan-log";
import { holdScreenAwake } from "@/lib/scanner/screen";
import { createVaultKey, openVault, sealVault, type SealedPack } from "@/lib/scanner/vault";
import { judgeQr, type ScanVerdict } from "@/lib/scanner/verify";
import { BACKUP_ALPHABET, bytesToBase64Url, decodeQrText } from "@/lib/tickets/codec";

type SavedDoor = {
  sessionHash: string;
  deviceHash: string;
  sealed: SealedPack;
  endsAt: string | null;
};

async function deviceHash(): Promise<string> {
  const existing = await readGateSecret<string>("deviceHash");
  if (existing) return existing;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = bytesToBase64Url(new Uint8Array(digest));
  await saveGateSecret("deviceHash", hash);
  return hash;
}

async function vaultKey(): Promise<CryptoKey> {
  const existing = await readGateSecret<CryptoKey>("vaultKey");
  if (existing) return existing;
  const key = await createVaultKey();
  await saveGateSecret("vaultKey", key);
  return key;
}

class SyncRefused extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SyncRefused";
  }
}

class SyncRetry extends Error {
  constructor() {
    super("This scan will retry.");
    this.name = "SyncRetry";
  }
}

function refusalMessage(error: string | undefined): string {
  if (error === "expired") return "Sync refused: this door link has expired";
  if (error === "unauthorized" || error === "wrong_device") return "Sync refused: this door link was not accepted";
  if (error === "too_many") return "Sync refused: that batch is too large";
  if (error) return `Sync refused: ${error}`;
  return "Sync refused.";
}

function verdictSentence(verdict: ScanVerdict): string {
  const extra: string[] = [];
  if (verdict.holderName) extra.push(verdict.holderName);
  if (verdict.phoneLast4) extra.push(`Phone ending ${verdict.phoneLast4}`);
  if (verdict.firstScannedAt) extra.push(`First scan ${verdict.firstScannedAt}`);
  const reason = extra.length > 0 ? verdict.reason.replace(/[.!?]+$/, "") : verdict.reason;
  return [reason, ...extra].join(". ");
}

function cue(kind: ScanVerdict["kind"]) {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(kind === "valid" ? 40 : [30, 40, 30]);
    }
  } catch {
    /* Sound is optional. The word on screen is the result. */
  }
}

export function LiveDoor({ token }: { token: string }) {
  const [pack, setPack] = useState<GatePack | null>(null);
  const [code, setCode] = useState("");
  const [qrText, setQrText] = useState("");
  const [backup, setBackup] = useState("");
  const [query, setQuery] = useState("");
  const [panel, setPanel] = useState<"door" | "backup" | "find">("door");
  const [verdict, setVerdict] = useState<ScanVerdict | null>(null);
  const [scans, setScans] = useState<StoredScan[]>([]);
  const [lock, setLock] = useState<BackupLock>({ wrong: 0, lockedUntil: null });
  const [note, setNote] = useState("");
  const [syncNote, setSyncNote] = useState("");
  const [checking, setChecking] = useState(false);
  const [ready, setReady] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const sessionRef = useRef("");
  const deviceRef = useRef("");
  const lastScanRef = useRef("");
  const verdictByScan = useRef(new Map<string, ScanVerdict>());

  useEffect(() => {
    void holdScreenAwake();
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    const log = openBrowserScanLog();
    void (async () => {
      const saved = await readGateSecret<SavedDoor>(`door:${token}`);
      const storedLock = await log.lock();
      setLock(storedLock);
      const priorScans = await readGateSecret<StoredScan[]>("scans");
      setScans(priorScans ?? []);
      const latest = priorScans?.[priorScans.length - 1];
      if (latest && !latest.admitted && latest.reason) {
        setVerdict({
          kind: "invalid",
          title: "REJECTED",
          reason: latest.reason,
          method: latest.method ?? "qr",
          countsAsQr: false,
          admitted: false,
        });
      }
      if (!saved) {
        setReady(true);
        return;
      }
      if (saved.endsAt && wipeDue(saved.endsAt, Date.now())) {
        await wipeGateStorage();
        setNote("This event list has been wiped.");
        setReady(true);
        return;
      }
      try {
        const key = await vaultKey();
        const opened = (await openVault(key, saved.sealed)) as GatePack;
        setPack(opened);
        sessionRef.current = saved.sessionHash;
        deviceRef.current = saved.deviceHash;
      } catch {
        setNote("This phone could not open the saved list.");
      }
      setReady(true);
    })();
  }, [token]);

  type SyncBody = { accepted: number; rejected: number; scans: Array<{ clientScanId?: string; admitted?: boolean; reason?: string }> };

  async function writeScans(next: StoredScan[]) {
    await saveStoredScans(next);
    setScans(next);
  }

  async function rememberRefusal(reason: string) {
    const rows = (await readGateSecret<StoredScan[]>("scans")) ?? [];
    await writeScans(rows.map((row) => (row.admitted && !row.synced ? { ...row, admitted: false, synced: true, reason } : row)));
  }

  async function rememberSync(result: SyncBody) {
    const rows = (await readGateSecret<StoredScan[]>("scans")) ?? [];
    const remote = new Map(result.scans.map((scan) => [scan.clientScanId, scan]));
    await writeScans(
      rows.map((row) => {
        const answer = remote.get(row.clientScanId);
        if (!answer) return row;
        if (answer.admitted === false) return { ...row, admitted: false, synced: true, reason: answer.reason || "Rejected" };
        return { ...row, admitted: true, synced: true };
      }),
    );
  }

  async function showRefusedScan(reason: string) {
    await rememberRefusal(reason);
    setSyncNote("");
    const own = verdictFor(lastScanRef.current, reason);
    setVerdict(
      own ?? {
        kind: "invalid",
        title: "REJECTED",
        reason,
        method: "qr",
        countsAsQr: false,
        admitted: false,
      },
    );
    cue("invalid");
  }

  function verdictFor(id: string, rejection?: string): ScanVerdict | null {
    const own = verdictByScan.current.get(id);
    if (!own) return null;
    if (!rejection) return own;
    return {
      kind: "invalid",
      title: "REJECTED",
      reason: rejection,
      holderName: own.holderName,
      phoneLast4: own.phoneLast4,
      method: own.method,
      countsAsQr: false,
      admitted: false,
    };
  }

  async function showSyncResult(result: SyncBody) {
    await rememberSync(result);
    const screenId = lastScanRef.current;
    const screen = result.scans.find((scan) => scan.clientScanId === screenId);
    if (result.rejected > 0) {
      setSyncNote(`${result.accepted} accepted, ${result.rejected} rejected.`);
      const own = screen?.admitted === false ? verdictFor(screenId, screen.reason || "Rejected") : verdictFor(screenId);
      if (own) {
        setVerdict(own);
        if (screen?.admitted === false) cue("invalid");
      }
      return;
    }
    setSyncNote("Synced.");
  }

  async function showSyncError(error: unknown) {
    if (error instanceof SyncRefused) {
      await showRefusedScan(error.message);
      return;
    }
    setSyncNote(navigator.onLine ? "The server is busy. This scan will retry." : "Still offline. This scan will retry.");
  }

  async function pushScans(): Promise<SyncBody> {
    const rows = (await readGateSecret<StoredScan[]>("scans")) ?? [];
    const pending = rows.filter((row) => row.admitted && !row.synced && row.clientScanId && row.token);
    if (!sessionRef.current || pending.length === 0) return { accepted: 0, rejected: 0, scans: [] };
    const response = await fetch("/api/gate/sync", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionHash: sessionRef.current,
        deviceHash: deviceRef.current,
        scans: pending.map((row) => ({
          clientScanId: row.clientScanId,
          token: row.token,
          method: row.method ?? "qr",
          scannedAt: row.scannedAt,
          qr: row.qr,
          backupCode: row.backupCode,
        })),
      }),
    });
    if (!response.ok) {
      if (response.status === 408 || response.status === 429 || response.status >= 500) throw new SyncRetry();
      const failed = (await response.json().catch(() => ({}))) as { error?: string };
      throw new SyncRefused(refusalMessage(failed.error));
    }
    const body = (await response.json()) as { accepted?: number; rejected?: number; scans?: Array<{ clientScanId?: string; admitted?: boolean; reason?: string }> };
    return { accepted: body.accepted ?? 0, rejected: body.rejected ?? 0, scans: body.scans ?? [] };
  }

  async function persistScan(next: ScanVerdict, row: Omit<StoredScan, "admitted" | "scannedAt"> & { scannedAt?: string }) {
    const queued = next.admitted && Boolean(row.token);
    const waitForServer = queued && navigator.onLine;
    if (!waitForServer) {
      setChecking(false);
      setVerdict(next);
      cue(next.kind);
    } else {
      setChecking(true);
    }
    if (!queued) return;
    const stored: StoredScan = { ...row, scannedAt: row.scannedAt ?? new Date().toISOString(), admitted: true };
    lastScanRef.current = stored.clientScanId ?? "";
    if (stored.clientScanId) verdictByScan.current.set(stored.clientScanId, next);
    setScans((current) => [...current, stored]);
    let showedLocal = !waitForServer;
    let settled = !waitForServer;
    const timer = waitForServer
      ? window.setTimeout(() => {
          if (settled) return;
          showedLocal = true;
          setChecking(false);
          setVerdict(next);
          cue(next.kind);
        }, 1_500)
      : 0;
    try {
      await openBrowserScanLog().rememberScan(stored);
      const result = await pushScans();
      settled = true;
      if (timer) window.clearTimeout(timer);
      await showSyncResult(result);
      if (waitForServer && result.rejected === 0) {
        setVerdict(next);
        if (!showedLocal) cue(next.kind);
      }
      setChecking(false);
    } catch (error) {
      settled = true;
      if (timer) window.clearTimeout(timer);
      if (error instanceof SyncRefused || error instanceof SyncRetry || error instanceof TypeError) {
        await showSyncError(error);
      }
      if (!(error instanceof SyncRefused)) {
        setVerdict(next);
        if (!showedLocal) cue(next.kind);
      }
      setChecking(false);
    }
  }

  async function redeem(event: FormEvent) {
    event.preventDefault();
    setNote("");
    const hash = await deviceHash();
    const response = await fetch("/api/gate/redeem", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, code, deviceHash: hash }),
    });
    const payload = (await response.json().catch(() => ({ ok: false }))) as { ok?: boolean; sessionHash?: string; pack?: GatePack };
    if (!response.ok || !payload.ok || !payload.pack || !payload.sessionHash) {
      setNote("Code not accepted.");
      return;
    }
    const key = await vaultKey();
    const sealed = await sealVault(key, payload.pack);
    const saved: SavedDoor = { sessionHash: payload.sessionHash, deviceHash: hash, sealed, endsAt: payload.pack.endsAt };
    await saveGateSecret(`door:${token}`, saved);
    setPack(payload.pack);
    sessionRef.current = payload.sessionHash;
    deviceRef.current = hash;
    setCode("");
  }

  async function scanText(text: string) {
    if (!pack) return;
    const decoded = decodeQrText(text);
    const token = decoded ? bytesToBase64Url(decoded.token) : "";
    const log = openBrowserScanLog();
    const prior = token ? await log.prior(token) : null;
    const localScans = prior ? [{ token, admitted: true, scannedAt: prior.scannedAt, verdict: "valid" }] : [];
    const next = await judgeQr({ text, eventId: pack.eventId, tickets: pack.tickets, nowMs: Date.now(), offsetMs: 0, scans: localScans });
    await persistScan(next, { token, method: "qr", qr: text, clientScanId: crypto.randomUUID() });
  }

  async function submitBackup(event: FormEvent) {
    event.preventDefault();
    const typed = backup.trim().toUpperCase();
    if (!pack || typed.length !== 8 || [...typed].some((char) => !BACKUP_ALPHABET.includes(char))) return;
    const log = openBrowserScanLog();
    const currentLock = await log.lock();
    const localScans = scans.filter((scan) => scan.admitted).map((scan) => ({ token: scan.token, admitted: true, scannedAt: scan.scannedAt, verdict: "valid" }));
    const next = await judgeBackup({ code: backup, tickets: pack.tickets.map((ticket) => ({ token: ticket.token, holderName: ticket.holderName, phoneLast4: ticket.phoneLast4, backupCodeHash: ticket.backupCodeHash, voided: ticket.voided })), lock: currentLock, nowMs: Date.now(), scans: localScans });
    if (next.reason === "Code not recognised") {
      const updated = noteWrongBackup(currentLock, Date.now()).lock;
      setLock(updated);
      await log.rememberLock(updated);
    }
    const ticket = pack.tickets.find((item) => item.holderName === next.holderName);
    await persistScan(next, { token: ticket?.token ?? "", method: "backup", backupCode: backup, clientScanId: crypto.randomUUID() });
    setBackup("");
  }

  async function checkIn(guestToken: string, name: string, phoneLast4: string) {
    if (!pack) return;
    const prior = await openBrowserScanLog().prior(guestToken);
    if (prior) {
      setVerdict({ kind: "already", title: "ALREADY SCANNED", reason: "Already scanned", holderName: name, phoneLast4, firstScannedAt: prior.scannedAt, method: "name", countsAsQr: false, admitted: false });
      return;
    }
    const next: ScanVerdict = { kind: "valid", title: "VALID", reason: "Checked in by name", holderName: name, phoneLast4, method: "name", countsAsQr: false, admitted: true };
    await persistScan(next, { token: guestToken, method: "name", clientScanId: crypto.randomUUID() });
  }

  const matches = pack ? findGuests(pack.tickets, query) : [];
  const locked = lock.lockedUntil !== null && Date.now() < lock.lockedUntil;

  if (!ready) {
    return (
      <main className="gate">
        <h1>Ready</h1>
      </main>
    );
  }

  return (
    <main className={`gate ${checking || !verdict ? "" : `gate-${verdict.kind}`}`}>
      {verdict && !checking ? null : <p className="gate-kicker">{pack ? pack.title : "Staff door"}</p>}
      <h1>{checking ? "Checking..." : (verdict?.title ?? (pack ? "Ready" : "Enter the door code"))}</h1>
      {pack && !verdict && !checking ? <div className="gate-finder">Point at the ticket QR</div> : null}
      {checking || !verdict ? (
        <p role="status">{checking ? "Checking this ticket" : note || (pack ? "Point the camera, or look the guest up." : "The code was shown once to the organiser.")}</p>
      ) : (
        <p role="alert">{verdictSentence(verdict)}</p>
      )}
      {syncNote ? <p role="status" aria-live="polite">{syncNote}</p> : null}
      {verdict && note ? <p role="status">{note}</p> : null}
      {!pack ? (
        <form onSubmit={(event) => void redeem(event)}>
          <label>
            Door code
            <input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="off" />
          </label>
          <button className="gate-hit" type="submit">
            Open this door
          </button>
        </form>
      ) : (
        <>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void scanText(qrText);
            }}
          >
            <label>
              Ticket code
              <input value={qrText} onChange={(event) => setQrText(event.target.value.trim())} autoComplete="off" />
            </label>
            <button className="gate-hit" type="submit">
              Check ticket
            </button>
          </form>
          <video ref={videoRef} muted playsInline aria-label="Camera preview" hidden={!cameraOn} />
          {panel === "find" ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
              }}
            >
              <label>
                Guest name or phone
                <input value={query} onChange={(event) => setQuery(event.target.value)} autoComplete="off" />
              </label>
              <ul>
                {matches.map((guest) => (
                  <li key={guest.token}>
                    {guest.holderName} · phone ending {guest.phoneLast4}. Ask for ID.
                    <button className="gate-hit" type="button" onClick={() => void checkIn(guest.token, guest.holderName, guest.phoneLast4)}>
                      Check in {guest.holderName}
                    </button>
                  </li>
                ))}
              </ul>
            </form>
          ) : null}
          {panel === "backup" ? (
            <form onSubmit={(event) => void submitBackup(event)}>
              <label>
                Backup code
                <input value={backup} onChange={(event) => setBackup(event.target.value.toUpperCase())} autoComplete="off" />
              </label>
              <div className="gate-keys">
                {BACKUP_ALPHABET.split("").map((letter) => (
                  <button key={letter} className="gate-hit" type="button" onClick={() => setBackup((current) => (current + letter).slice(0, 8))}>
                    {letter}
                  </button>
                ))}
              </div>
              <button className="gate-hit" type="submit" disabled={locked || backup.length !== 8 || [...backup].some((char) => !BACKUP_ALPHABET.includes(char))}>
                {locked ? "Code entry locked" : "Check code"}
              </button>
            </form>
          ) : null}
          <div className="gate-actions">
            <button className="gate-hit" type="button" onClick={() => setPanel("backup")}>
              Backup code
            </button>
            <button className="gate-hit" type="button" onClick={() => setPanel("find")}>
              Find by name
            </button>
            <button
              className="gate-hit"
              type="button"
              onClick={() => {
                void pushScans()
                  .then((result) => showSyncResult(result))
                  .catch((error: unknown) => showSyncError(error));
              }}
            >
              Sync
            </button>
            <button
              className="gate-hit"
              type="button"
              onClick={() => {
                if (!navigator.mediaDevices?.getUserMedia) {
                  setNote("Camera is unavailable. Type the ticket code.");
                  return;
                }
                void navigator.mediaDevices
                  .getUserMedia({ video: { facingMode: "environment" } })
                  .then(async (stream) => {
                    const video = videoRef.current;
                    if (!video) {
                      stream.getTracks().forEach((track) => track.stop());
                      return;
                    }
                    setCameraOn(true);
                    video.srcObject = stream;
                    await video.play();
                    const canvas = document.createElement("canvas");
                    const context = canvas.getContext("2d", { willReadFrequently: true });
                    const decoder = (await import("jsqr")).default;
                    const read = () => {
                      if (video.readyState >= 2 && context) {
                        canvas.width = video.videoWidth;
                        canvas.height = video.videoHeight;
                        context.drawImage(video, 0, 0);
                        const frame = context.getImageData(0, 0, canvas.width, canvas.height);
                        const found = decoder(frame.data, frame.width, frame.height);
                        if (found?.data) void scanText(found.data);
                      }
                      requestAnimationFrame(read);
                    };
                    read();
                  })
                  .catch(() => setNote("Camera is unavailable. Type the ticket code."));
              }}
            >
              Use camera
            </button>
          </div>
        </>
      )}
    </main>
  );
}
