import { isValidPhone, normalizeIndianPhone } from "./ist-time.ts";

export const CONTACT_TIMES = [
  { value: "WORKING_HOURS", label: "Working hours" },
  { value: "NON_WORKING_HOURS", label: "Outside working hours" },
  { value: "ANY_TIME", label: "Any time" },
] as const;

/** Column names of the waitlist_signups table. */
export type WaitlistRow = {
  name: string;
  phone: string;
  email: string;
  region: string;
  pin_code: string;
  contact_time: string;
};

export type WaitlistField = "name" | "phone" | "email" | "region" | "pinCode" | "contactTime";

export type WaitlistResult =
  | { ok: true; row: WaitlistRow }
  | { ok: false; field: WaitlistField; error: string };

/** Checks what the form sent. The table repeats these limits, as its public key can be used directly. */
export function parseWaitlistEntry(input: unknown): WaitlistResult {
  const raw = (input ?? {}) as Record<string, unknown>;
  const text = (field: WaitlistField) => {
    const value = raw[field];
    return typeof value === "string" ? value.trim() : "";
  };
  const fail = (field: WaitlistField, error: string): WaitlistResult => ({ ok: false, field, error });

  const row: WaitlistRow = {
    name: text("name"),
    phone: normalizeIndianPhone(text("phone")),
    email: text("email").toLowerCase(),
    region: text("region"),
    pin_code: text("pinCode"),
    contact_time: text("contactTime"),
  };
  if (!row.name || row.name.length > 100) return fail("name", "Enter your name (up to 100 characters).");
  if (!isValidPhone(row.phone)) return fail("phone", "Enter a valid phone number, such as 98765 43210.");
  if (row.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
    return fail("email", "Enter a valid email address.");
  }
  if (!row.region || row.region.length > 100) return fail("region", "Enter your city or region (up to 100 characters).");
  if (!/^[1-9]\d{5}$/.test(row.pin_code)) return fail("pinCode", "Enter a 6-digit PIN code.");
  if (!CONTACT_TIMES.some((option) => option.value === row.contact_time)) {
    return fail("contactTime", "Choose when we can contact you.");
  }
  return { ok: true, row };
}
