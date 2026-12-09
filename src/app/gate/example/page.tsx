import { backupCodeHash } from "@/lib/scanner/backup";
import { ScannerApp } from "@/components/scanner/ScannerApp";
import { loadExampleEvents } from "@/lib/events/home";
import { bytesToBase64Url, timeWindow } from "@/lib/tickets/codec";
import { newTicketKey, signWindow } from "@/lib/tickets/keys";

export const metadata = { robots: { index: false, follow: false } };

export default async function ExampleGatePage() {
  const keys = newTicketKey();
  const token = crypto.getRandomValues(new Uint8Array(16));
  const nowMs = Date.now();
  const sampleText = signWindow(keys.privateKey, token, timeWindow(nowMs, 0), 0);
  const otherKey = newTicketKey();
  const wrongText = signWindow(otherKey.privateKey, crypto.getRandomValues(new Uint8Array(16)), timeWindow(nowMs, 0), 0);
  const backupCode = "ABCD2345";
  const publicToken = bytesToBase64Url(token);
  const home = loadExampleEvents(new Date()).find((item) => item.href === "/e/example-highlife");
  const endsAt = home
    ? new Date(new Date(home.startsAt).getTime() + 4 * 60 * 60 * 1000).toISOString()
    : "2027-03-20T23:00:00.000Z";
  const pack = {
    eventId: "e-highlife",
    title: "Highlife Night",
    endsAt,
    tickets: [
      {
        token: publicToken,
        publicKey: bytesToBase64Url(keys.publicKey),
        revocation: 0,
        fixedQr: false,
        holderName: "A".repeat(60),
        tierName: "General",
        voided: false,
        phoneLast4: "0142",
        backupCodeHash: await backupCodeHash(publicToken, backupCode),
        eventId: "e-highlife",
      },
      ...["Akosua Adwoa Ọkọ", "فاطمة", "王伟"].map((holderName, index) => ({
        token: `guest-${index}`,
        publicKey: bytesToBase64Url(keys.publicKey),
        revocation: 0,
        fixedQr: false,
        holderName,
        tierName: "General",
        voided: false,
        phoneLast4: ["0142", "2204", "8891"][index] ?? "0000",
        backupCodeHash: "",
        eventId: "e-highlife",
      })),
    ],
  };
  return <ScannerApp pack={pack} sampleText={sampleText} wrongText={wrongText} backupCode={backupCode} nowMs={nowMs} />;
}
