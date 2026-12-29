import { sql } from "./db";
import { EARLY_ACCESS_ENABLED } from "./types";

// Deliberate product rule: a waitlist email unlocks unlimited tracking on this
// device until paid Pro exists. This is Early Access, not a billing check.
export async function grantEarlyAccess(ledgerId: string): Promise<boolean> {
  if (!EARLY_ACCESS_ENABLED) return false;
  await sql(`update ledgers set is_pro = true, updated_at = now() where id = $1`, [ledgerId]);
  return true;
}
