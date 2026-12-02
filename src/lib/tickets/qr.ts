import QRCode from "qrcode";

/** Dark modules on a white plate, with a 4-module quiet zone. The colours do not follow the theme. */
export async function qrSvg(text: string): Promise<string> {
  const svg = await QRCode.toString(text, {
    type: "svg",
    margin: 4,
    errorCorrectionLevel: "M",
    color: { dark: "#16120E", light: "#FFFFFF" },
  });
  if (!svg.includes("#16120E") || !svg.toLowerCase().includes("#ffffff")) {
    throw new Error("qr_contrast");
  }
  return svg.replace("<svg ", '<svg aria-hidden="true" focusable="false" ');
}
