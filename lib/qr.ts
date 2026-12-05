import "server-only";

import { toDataURL } from "qrcode";

export async function profileQrDataUrl(url: string): Promise<string> {
  const dataUrl = await toDataURL(url, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 220,
    color: {
      dark: "#16181d",
      light: "#ffffff",
    },
  });
  if (!dataUrl.startsWith("data:image/png;base64,")) {
    throw new Error("LinkUp could not build a profile QR code.");
  }
  return dataUrl;
}
