import {
  CATEGORIES,
  PAID_BY,
  STATUSES,
  type Category,
  type PaidBy,
  type Status,
} from "./types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

export function cleanMultiline(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n/g, "\n").trim().slice(0, max);
}

export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && (CATEGORIES as readonly string[]).includes(value);
}

export function isStatus(value: unknown): value is Status {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value);
}

export function isPaidBy(value: unknown): value is PaidBy {
  return typeof value === "string" && (PAID_BY as readonly string[]).includes(value);
}

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isSharePercent(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100;
}

export function isEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 && EMAIL_RE.test(value.trim());
}

export function parseReceiptDataUrl(value: unknown): Buffer | null | "invalid" {
  if (value == null || value === "") return null;
  if (typeof value !== "string") return "invalid";
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!match) return "invalid";
  const buffer = Buffer.from(match[1], "base64");
  if (buffer.length < 32 || buffer.length > 350_000) return "invalid";
  if (buffer[0] !== 0xff || buffer[1] !== 0xd8) return "invalid";
  return buffer;
}

export function parseChildrenInput(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const children = value
    .map((item) => cleanText(item, 60))
    .filter(Boolean)
    .slice(0, 12);
  return children;
}
