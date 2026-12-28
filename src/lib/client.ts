import type { LedgerPayload } from "./types";

export async function api<T = LedgerPayload>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: {
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string; code?: string };
  if (!response.ok) {
    const error = new Error(data.error || "Something went wrong.") as Error & { code?: string; status?: number };
    error.code = data.code;
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function compressReceipt(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxEdge = 1000;
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not read that image.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  let quality = 0.74;
  let dataUrl = canvas.toDataURL("image/jpeg", quality);
  while (dataUrl.length > 450_000 && quality > 0.45) {
    quality -= 0.08;
    dataUrl = canvas.toDataURL("image/jpeg", quality);
  }
  if (dataUrl.length > 450_000) {
    throw new Error("That receipt is too large. Try a closer crop or a smaller photo.");
  }
  return dataUrl;
}

export function makeSampleReceipt(label: string, amount: string, date: string): string {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 860;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create sample receipt.");

  ctx.fillStyle = "#f7f4ee";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#fffdf9";
  ctx.fillRect(36, 36, 568, 788);
  ctx.strokeStyle = "#d9d0c3";
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, 568, 788);

  ctx.fillStyle = "#0f766e";
  ctx.fillRect(36, 36, 568, 18);

  ctx.fillStyle = "#1b2430";
  ctx.font = "600 28px Georgia, serif";
  ctx.fillText(label, 64, 110);
  ctx.font = "16px sans-serif";
  ctx.fillStyle = "#5c6773";
  ctx.fillText("Sample receipt for CourtReady demo", 64, 142);
  ctx.fillText(date, 64, 170);

  ctx.strokeStyle = "#e4ddd2";
  ctx.beginPath();
  ctx.moveTo(64, 198);
  ctx.lineTo(576, 198);
  ctx.stroke();

  ctx.fillStyle = "#1b2430";
  ctx.font = "18px sans-serif";
  ctx.fillText("Item", 64, 240);
  ctx.fillText("Amount", 430, 240);
  ctx.fillText("Shared child expense", 64, 280);
  ctx.fillText(amount, 430, 280);

  ctx.beginPath();
  ctx.moveTo(64, 310);
  ctx.lineTo(576, 310);
  ctx.stroke();

  ctx.font = "600 22px sans-serif";
  ctx.fillText("Total", 64, 356);
  ctx.fillText(amount, 430, 356);

  ctx.fillStyle = "#5c6773";
  ctx.font = "14px sans-serif";
  ctx.fillText("Thank you. Keep this receipt with your records.", 64, 760);

  return canvas.toDataURL("image/jpeg", 0.78);
}
