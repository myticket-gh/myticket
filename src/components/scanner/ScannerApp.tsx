"use client";

import { useRef, useState } from "react";

import { BACKUP_ALPHABET } from "@/lib/tickets/codec";
import { judgeBackup, noteWrongBackup, type BackupLock } from "@/lib/scanner/backup";
import type { GatePack } from "@/lib/scanner/pack";
import { findGuests } from "@/lib/scanner/lookup";
import { judgeQr, type LocalScan, type ScanVerdict } from "@/lib/scanner/verify";

type Props = {
  pack: GatePack;
  sampleText: string;
  wrongText: string;
  backupCode: string;
  nowMs: number;
};

function cue(kind: ScanVerdict["kind"]) {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(kind === "valid" ? 40 : [30, 40, 30]);
    }
    const audio = new AudioContext();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = kind === "valid" ? 880 : kind === "already" ? 440 : 220;
    gain.gain.value = 0.05;
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + 0.12);
    window.setTimeout(() => void audio.close(), 400);
  } catch {
    /* A phone can refuse sound. The word on screen still says the result. */
  }
}

export function ScannerApp({ pack, sampleText, wrongText, backupCode, nowMs }: Props) {
  const [verdict, setVerdict] = useState<ScanVerdict | null>(null);
  const [scans, setScans] = useState<LocalScan[]>([]);
  const [panel, setPanel] = useState<"door" | "backup" | "find">("door");
  const [code, setCode] = useState("");
  const [lock, setLock] = useState<BackupLock>({ wrong: 0, lockedUntil: null });
  const [query, setQuery] = useState("");
  const [cameraNote, setCameraNote] = useState("");
  const [cameraOn, setCameraOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const lockRef = useRef(lock);
  lockRef.current = lock;

  async function show(next: ScanVerdict, token: string, report = true) {
    setVerdict(next);
    cue(next.kind);
    if (next.admitted) {
      const scannedAt = new Date(nowMs).toISOString();
      setScans((current) => [...current, { token, admitted: true, scannedAt, verdict: next.kind }]);
      if (!report) return;
      await fetch("/api/gate/example-sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clientScanId: `${token}:${scans.length}` }),
      }).catch(() => undefined);
    }
  }

  async function scanText(text: string) {
    const next = await judgeQr({ text, eventId: pack.eventId, tickets: pack.tickets, nowMs, offsetMs: 0, scans });
    const token = pack.tickets.find((ticket) => next.holderName === ticket.holderName)?.token ?? "unknown";
    await show(next, next.kind === "wrong" ? "other-event" : token);
  }

  async function submitCode(value: string) {
    const current = lockRef.current;
    if (current.lockedUntil !== null && Date.now() < current.lockedUntil) {
      setVerdict({ kind: "invalid", title: "INVALID", reason: "Code entry locked", method: "backup", countsAsQr: false, admitted: false });
      return;
    }
    const counted = noteWrongBackup(current, Date.now()).lock;
    lockRef.current = counted;
    setLock(counted);
    const next = await judgeBackup({
      code: value,
      tickets: pack.tickets,
      lock: current,
      nowMs,
      scans,
    });
    if (next.reason !== "Code not recognised") {
      lockRef.current = current;
      setLock(current);
    }
    const token = pack.tickets.find((ticket) => ticket.holderName === next.holderName)?.token ?? pack.tickets[0]?.token ?? "";
    await show(next, token);
    setCode("");
  }

  const matches = findGuests(pack.tickets, query);
  const locked = lock.lockedUntil !== null && Date.now() < lock.lockedUntil;

  return (
    <main className={`gate ${verdict ? `gate-${verdict.kind}` : ""}`}>
      {verdict ? null : <p className="gate-kicker">Door · {pack.title}</p>}
      <h1>{verdict?.title ?? "Ready"}</h1>
      <p role="alert">
        {verdict ? `${verdict.reason}${verdict.holderName ? `. ${verdict.holderName}` : ""}${verdict.phoneLast4 ? `. Phone ending ${verdict.phoneLast4}` : ""}${verdict.firstScannedAt ? `. First scan ${verdict.firstScannedAt}` : ""}` : "Point the camera, or look the guest up."}
      </p>
      {!verdict ? <div className="gate-finder">Point at the ticket QR</div> : null}
      {cameraNote ? <p>{cameraNote}</p> : null}
      <video ref={videoRef} muted playsInline aria-label="Camera preview" hidden={!cameraOn} />
      {panel === "find" ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
          }}
        >
          <label>
            Guest name
            <input value={query} onChange={(event) => setQuery(event.target.value)} autoComplete="off" />
          </label>
          <ul>
            {matches.map((ticket) => (
              <li key={ticket.token}>
                {ticket.holderName} · phone ending {ticket.phoneLast4}. Ask for ID.
                <button
                  className="gate-hit"
                  type="button"
                  onClick={() => {
                    const prior = scans.find((scan) => scan.token === ticket.token && scan.admitted);
                    if (prior) {
                      setVerdict({ kind: "already", title: "ALREADY SCANNED", reason: "Already scanned", holderName: ticket.holderName, phoneLast4: ticket.phoneLast4, firstScannedAt: prior.scannedAt, method: "name", countsAsQr: false, admitted: false });
                      return;
                    }
                    void show({ kind: "valid", title: "VALID", reason: "Checked in by name", holderName: ticket.holderName, phoneLast4: ticket.phoneLast4, method: "name", countsAsQr: false, admitted: true }, ticket.token, false);
                  }}
                >
                  Check in {ticket.holderName}
                </button>
              </li>
            ))}
          </ul>
        </form>
      ) : null}
      {panel === "backup" ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submitCode(code);
          }}
        >
          <label>
            Backup code
            <input value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} autoComplete="off" inputMode="text" />
          </label>
          <div className="gate-keys">
            {BACKUP_ALPHABET.split("").map((letter) => (
              <button key={letter} className="gate-hit" type="button" onClick={() => setCode((current) => (current + letter).slice(0, 8))}>
                {letter}
              </button>
            ))}
          </div>
          <button className="gate-hit" type="submit" disabled={locked}>
            {locked ? "Code entry locked" : "Check code"}
          </button>
          <p>Sample backup code {backupCode}. Five wrong codes lock entry. Scanning stays open.</p>
        </form>
      ) : null}
      <div className="gate-actions">
        <button className="gate-hit" type="button" onClick={() => void scanText(sampleText)}>
          Scan sample ticket
        </button>
        <button className="gate-hit" type="button" onClick={() => void scanText(wrongText)}>
          Scan another event
        </button>
        <button className="gate-hit" type="button" onClick={() => void scanText("not-a-ticket")}>
          Check an edited ticket
        </button>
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
            if (!navigator.mediaDevices?.getUserMedia) {
              setCameraNote("Camera is unavailable. Use the backup code or the name.");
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
              .catch(() => {
                setCameraNote("Camera is unavailable. Use the backup code or the name.");
              });
          }}
        >
          Use camera
        </button>
      </div>
    </main>
  );
}
