import type { PrescriptionItem, StaffRole } from "../types.ts";
import { canSignClinicalNote } from "./permissions.ts";

export type NoteValidationResult =
  | { ok: true }
  | { ok: false; code: "FORBIDDEN_ROLE" | "INVALID_NOTE"; error: string };

export function validateNoteForSign(input: {
  role: StaffRole;
  patientName: string;
  chiefComplaint: string;
  workingDiagnosis: string;
}): NoteValidationResult {
  if (!canSignClinicalNote(input.role)) {
    return {
      ok: false,
      code: "FORBIDDEN_ROLE",
      error:
        "Only an authenticated Doctor can approve, sign, and lock a clinical note.",
    };
  }
  if (!input.patientName.trim()) {
    return {
      ok: false,
      code: "INVALID_NOTE",
      error: "Select a patient before signing the consultation note.",
    };
  }
  if (input.chiefComplaint.trim().length < 5) {
    return {
      ok: false,
      code: "INVALID_NOTE",
      error: "Chief complaint and clinical history must be entered before signing.",
    };
  }
  if (input.workingDiagnosis.trim().length < 2) {
    return {
      ok: false,
      code: "INVALID_NOTE",
      error: "Working diagnosis is required before locking the clinical note.",
    };
  }
  return { ok: true };
}

export async function computeNoteContentHash(payload: {
  patientName: string;
  chiefComplaint: string;
  workingDiagnosis: string;
  prescription: PrescriptionItem[];
  followUpDate: string | null;
}): Promise<string> {
  const canonical = JSON.stringify({
    patientName: payload.patientName.trim(),
    chiefComplaint: payload.chiefComplaint.trim(),
    workingDiagnosis: payload.workingDiagnosis.trim(),
    prescription: payload.prescription.map((rx) => ({
      medicine: rx.medicine.trim(),
      instruction: rx.instruction.trim(),
      duration: rx.duration.trim(),
    })),
    followUpDate: payload.followUpDate ?? null,
  });

  const encoded = new TextEncoder().encode(canonical);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
