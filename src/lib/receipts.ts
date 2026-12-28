export function receiptToDataUrl(value: unknown): string | null {
  if (!value) return null;
  let buffer: Buffer;
  if (Buffer.isBuffer(value)) buffer = value;
  else if (value instanceof Uint8Array) buffer = Buffer.from(value);
  else if (typeof value === "string") {
    if (value.startsWith("\\x")) buffer = Buffer.from(value.slice(2), "hex");
    else buffer = Buffer.from(value, "base64");
  } else {
    return null;
  }
  if (buffer.length === 0) return null;
  return `data:image/jpeg;base64,${buffer.toString("base64")}`;
}

export function dateOnly(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "string") return value.slice(0, 10);
  return "";
}
