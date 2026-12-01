import { QRCodeWriter, BarcodeFormat } from "@zxing/library";
export function qrData(value) {
  const matrix = new QRCodeWriter().encode(
    value,
    BarcodeFormat.QR_CODE,
    192,
    192,
  );
  const canvas = document.createElement("canvas");
  canvas.width = matrix.getWidth();
  canvas.height = matrix.getHeight();
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#000";
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++)
      if (matrix.get(x, y)) context.fillRect(x, y, 1, 1);
  return canvas.toDataURL("image/png");
}
export function upiUri(invoice) {
  if (!invoice.upi?.id || !invoice.payments?.some((p) => p.method === "UPI"))
    return null;
  return (
    "upi://pay?" +
    new URLSearchParams({
      pa: invoice.upi.id,
      pn: invoice.upi.name,
      am: Number(invoice.total).toFixed(2),
      cu: "INR",
      tn: invoice.number,
      tr: invoice.number,
    })
  );
}
