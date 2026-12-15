import QRCode from "qrcode";

/** QR of the public event link only. The file name carries the event title. */
export async function qrPosterSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: "svg",
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#16120E", light: "#FFFFFF" },
  });
}
