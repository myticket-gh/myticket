import QRCode from "qrcode";

/** A4 poster PDF. The QR is the event link, never a ticket. */
export function posterPdf(input: { title: string; when: string; url: string }): Uint8Array {
  const qr = QRCode.create(input.url, { errorCorrectionLevel: "M" });
  const size = qr.modules.size;
  const cell = 8;
  const quiet = 2;
  const grid = (size + quiet * 2) * cell;
  const left = Math.round((595 - grid) / 2);
  const top = 460;
  const commands = [
    "BT /F1 22 Tf 48 760 Td",
    `(${pdfEscape(input.title.slice(0, 80))}) Tj`,
    "0 -28 Td /F1 12 Tf",
    `(${pdfEscape(input.when.slice(0, 80))}) Tj`,
    "0 -22 Td",
    "(Scan to buy tickets. This QR is not a ticket.) Tj",
    "0 -18 Td",
    `(${pdfEscape(input.url)}) Tj ET`,
  ];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (!qr.modules.get(y, x)) continue;
      const px = left + (x + quiet) * cell;
      const py = top - (y + quiet) * cell;
      commands.push(`${px} ${py} ${cell} ${cell} re f`);
    }
  }
  const stream = commands.join("\n");
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Count 1 /Kids [3 0 R] >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
    `4 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj\n`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(pdf.length);
    pdf += object;
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

export async function qrPng(url: string): Promise<Buffer> {
  return QRCode.toBuffer(url, {
    type: "png",
    margin: 1,
    width: 512,
    errorCorrectionLevel: "M",
    color: { dark: "#16120E", light: "#FFFFFF" },
  });
}

function pdfEscape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}
