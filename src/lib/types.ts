export const CATEGORIES = [
  "Medical/Dental",
  "Childcare/Daycare",
  "School & Supplies",
  "Activities/Sports",
  "Clothing/Essentials",
  "Other",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const STATUSES = ["unpaid", "requested", "paid"] as const;
export type Status = (typeof STATUSES)[number];

export const PAID_BY = ["me", "coparent"] as const;
export type PaidBy = (typeof PAID_BY)[number];

export const FREE_EXPENSE_LIMIT = 10;
export const MAX_EXPENSES = 500;
export const MAX_RECEIPT_BYTES = 350_000;

// Paid Pro is not live yet. Joining the waitlist is the intentional Early Access unlock.
export const EARLY_ACCESS_ENABLED = true;
export const EARLY_ACCESS_COPY = "Early Access: unlimited tracking free while Pro is in beta";

export type LedgerSettings = {
  parentName: string;
  coparentName: string;
  caseNumber: string;
  children: string[];
  defaultCoparentShare: number;
  isPro: boolean;
  settingsFromSample: boolean;
};

export type Expense = {
  id: string;
  date: string;
  childName: string;
  category: Category;
  description: string;
  amountCents: number;
  paidBy: PaidBy;
  coparentSharePercent: number;
  status: Status;
  notes: string;
  receiptRef: string | null;
  receiptDataUrl: string | null;
  isSample: boolean;
};

export type LedgerPayload = {
  settings: LedgerSettings;
  expenses: Expense[];
  expenseCount: number;
  freeLimit: number;
};
