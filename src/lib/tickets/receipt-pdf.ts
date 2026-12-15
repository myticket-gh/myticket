import type { ReceiptView } from "./my-tickets";

function pdfString(value: string): string {
  const clean = value
    .replaceAll("GH¢\u00a0", "GHS ")
    .replaceAll("GH¢", "GHS")
    .replaceAll("×", "x")
    .replaceAll("•", "*");
  let out = "";
  for (const char of clean) {
    const code = char.charCodeAt(0);
    if (char === "(" || char === ")" || char === "\\") out += `\\${char}`;
    else if (code >= 32 && code <= 126) out += char;
    else if (code === 160) out += " ";
    else out += " ";
  }
  return out;
}

export function receiptPdfBytes(view: ReceiptView): Uint8Array {
  const lines = [
    "My Ticket receipt",
    view.orderLine,
    view.title,
    view.detail,
    "",
    ...view.lines.map((line) => `${line.label}  ${line.amount}`),
    "",
    ...view.meta.map((row) => `${row.label}: ${row.value}`),
    "",
    view.note,
  ];
  const commands = ["BT", "/F1 11 Tf", "48 790 Td", "16 TL"];
  for (const line of lines) commands.push(`(${pdfString(line)}) Tj`, "T*");
  commands.push("ET");
  const stream = commands.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(body.length);
    body += `${index + 1} 0 obj ${object} endobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n`;
  body += "0000000000 65535 f \n";
  for (const offset of offsets) body += `${String(offset).padStart(10, "0")} 00000 n \n`;
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(body);
}
