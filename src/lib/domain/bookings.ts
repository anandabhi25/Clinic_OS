import { z } from "zod";
import type { Booking, BookingState, Doctor } from "../types.ts";
import { addMinutesToIso, buildIstIso, formatIstTime } from "./ist-time.ts";

export const ACTIVE_OCCUPYING_STATES: ReadonlySet<BookingState> = new Set([
  "REVIEW_REQUESTED",
  "APPROVED",
  "CONFIRMED",
]);

const ALLOWED_TRANSITIONS: Record<BookingState, readonly BookingState[]> = {
  REVIEW_REQUESTED: ["APPROVED", "CONFIRMED", "REJECTED", "CANCELLED"],
  APPROVED: ["CONFIRMED", "CANCELLED", "COMPLETED", "REVIEW_REQUESTED"],
  CONFIRMED: ["COMPLETED", "CANCELLED", "REVIEW_REQUESTED"],
  REJECTED: ["REVIEW_REQUESTED"],
  CANCELLED: ["REVIEW_REQUESTED"],
  COMPLETED: [],
};

export function isValidBookingTransition(
  from: BookingState,
  to: BookingState,
): boolean {
  if (from === to) return true;
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export type SlotValidationResult =
  | { ok: true }
  | {
      ok: false;
      code:
        | "INVALID_TIME_RANGE"
        | "BOOKING_DOCTOR_ON_LEAVE"
        | "BOOKING_SLOT_CONFLICT";
      error: string;
      conflictWith?: Booking;
    };

export function validateBookingSlot(input: {
  doctor: Doctor | null;
  startsAt: string;
  endsAt: string;
  existingBookings: readonly Booking[];
  ignoreBookingId?: string;
}): SlotValidationResult {
  const startMs = new Date(input.startsAt).getTime();
  const endMs = new Date(input.endsAt).getTime();

  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return {
      ok: false,
      code: "INVALID_TIME_RANGE",
      error: "Appointment end time must be after the start time.",
    };
  }

  if (input.doctor && input.doctor.status === "ON_LEAVE") {
    return {
      ok: false,
      code: "BOOKING_DOCTOR_ON_LEAVE",
      error: `${input.doctor.displayName} is currently marked On leave. Pick another doctor or change their status first.`,
    };
  }

  if (!input.doctor) return { ok: true };

  const conflict = input.existingBookings.find((existing) => {
    if (existing.id === input.ignoreBookingId) return false;
    if (existing.doctorId !== input.doctor?.id) return false;
    if (!ACTIVE_OCCUPYING_STATES.has(existing.state)) return false;
    const existingStart = new Date(existing.startsAt).getTime();
    const existingEnd = new Date(existing.endsAt).getTime();
    return existingStart < endMs && existingEnd > startMs;
  });

  if (conflict) {
    return {
      ok: false,
      code: "BOOKING_SLOT_CONFLICT",
      error: `Slot clashes with ${conflict.patientName} (${formatIstTime(conflict.startsAt)} – ${formatIstTime(conflict.endsAt)}).`,
      conflictWith: conflict,
    };
  }

  return { ok: true };
}

export type SuggestedSlot = {
  hhmm: string;
  startsAt: string;
  endsAt: string;
  label: string;
};

export function findNextAvailableSlots(input: {
  doctor: Doctor;
  dateKey: string;
  fromTime?: string;
  durationMinutes?: number;
  existingBookings: readonly Booking[];
  ignoreBookingId?: string;
  count?: number;
}): SuggestedSlot[] {
  if (input.doctor.status === "ON_LEAVE") return [];
  const duration = input.durationMinutes ?? 20;
  const maxCount = input.count ?? 4;
  const [fromH, fromM] = (input.fromTime ?? "09:00").split(":").map(Number);
  const startMinuteOfDay = Math.max(9 * 60, (fromH || 9) * 60 + (fromM || 0));
  const endMinuteOfDay = 20 * 60;
  const step = duration >= 30 ? 30 : 20;
  const slots: SuggestedSlot[] = [];

  for (
    let mins = startMinuteOfDay;
    mins + duration <= endMinuteOfDay && slots.length < maxCount;
    mins += step
  ) {
    const hh = String(Math.floor(mins / 60)).padStart(2, "0");
    const mm = String(mins % 60).padStart(2, "0");
    const hhmm = `${hh}:${mm}`;
    const startsAt = buildIstIso(input.dateKey, hhmm);
    const endsAt = addMinutesToIso(startsAt, duration);
    const check = validateBookingSlot({
      doctor: input.doctor,
      startsAt,
      endsAt,
      existingBookings: input.existingBookings,
      ignoreBookingId: input.ignoreBookingId,
    });
    if (check.ok) {
      slots.push({
        hhmm,
        startsAt,
        endsAt,
        label: formatIstTime(startsAt),
      });
    }
  }

  return slots;
}

export const bookingFormSchema = z.object({
  patientName: z.string().trim().min(2, "Patient name is required."),
  patientPhone: z.string().trim().min(10, "Enter a valid mobile number."),
  doctorId: z.string().min(1, "Select a doctor."),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date."),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Pick a valid start time."),
  durationMinutes: z.number().int().min(10).max(120),
  visitType: z.enum([
    "New patient",
    "Follow-up",
    "Procedure review",
    "Walk-in",
    "AI draft",
  ]),
  language: z.enum(["Hindi", "English", "Hinglish"]),
  intent: z.string().trim().max(400),
});
