import type {
  ActionResult,
  AuditEntry,
  Booking,
  BookingSource,
  BookingState,
  ClinicAutomationRules,
  ClinicWorkspace,
  ConsultationNote,
  Doctor,
  DoctorStatus,
  FollowUpChannel,
  FollowUpPriority,
  FollowUpStatus,
  FollowUpTask,
  Patient,
  PrescriptionItem,
  Specialty,
  StaffInvitation,
  StaffRole,
  VisitType,
} from "../types.ts";

export type ActorContext = {
  id: string;
  name: string;
  role: StaffRole;
};

export type ClinicSnapshot = {
  workspace: ClinicWorkspace;
  doctors: Doctor[];
  patients: Patient[];
  bookings: Booking[];
  notes: ConsultationNote[];
  followUps: FollowUpTask[];
  invitations: StaffInvitation[];
  auditLog: AuditEntry[];
  automationRules: ClinicAutomationRules;
};

export type CreateBookingInput = {
  patientId: string | null;
  doctorId: string | null;
  patientName: string;
  patientPhone: string;
  doctorName: string;
  specialty: Specialty;
  startsAt: string;
  endsAt: string;
  state: Extract<BookingState, "REVIEW_REQUESTED" | "CONFIRMED">;
  source: BookingSource;
  visitType: VisitType;
  language: "Hindi" | "English" | "Hinglish";
  intent: string;
  confidence?: number;
  idempotencyKey?: string;
};

export type RegisterPatientInput = {
  fullName: string;
  phoneE164: string;
  age: number | null;
  sex: string;
  preferredLanguage: "Hindi" | "English" | "Hinglish";
  primarySpecialty: Specialty;
  allergies: string;
  whatsappConsent: boolean;
};

export type SaveNoteInput = {
  noteId?: string;
  patientId: string | null;
  bookingId: string | null;
  patientName: string;
  specialty: Specialty;
  chiefComplaint: string;
  workingDiagnosis: string;
  prescription: PrescriptionItem[];
  followUpDate: string | null;
  followUpReason: string;
  followUpPriority: FollowUpPriority;
};

export type SignedNoteResult = {
  note: ConsultationNote;
  createdFollowUp: FollowUpTask | null;
  /** Set when the note was signed but its follow-up could not be saved. */
  followUpError?: string;
};

export type CreateFollowUpInput = {
  patientId: string | null;
  doctorId: string | null;
  sourceNoteId?: string | null;
  patientName: string;
  patientPhone: string;
  doctorName: string;
  reason: string;
  dueAt: string;
  priority: FollowUpPriority;
  channel: FollowUpChannel;
};

export const DEFAULT_AUTOMATION_RULES: ClinicAutomationRules = {
  autoCreateFollowUpOnSign: true,
  reminderLeadHours: 24,
  smsFallbackEnabled: true,
  overdueEscalationDays: 3,
  defaultSlotMinutes: 20,
};

export interface ClinicRepository {
  readonly mode: "supabase" | "sandbox";
  loadAll(): Promise<ActionResult<ClinicSnapshot>>;

  createBooking(
    input: CreateBookingInput,
    actor: ActorContext,
  ): Promise<ActionResult<Booking>>;
  approveBooking(
    bookingId: string,
    actor: ActorContext,
  ): Promise<ActionResult<Booking>>;
  rejectBooking(
    bookingId: string,
    reason: string,
    actor: ActorContext,
  ): Promise<ActionResult<Booking>>;
  returnBookingToReview(
    bookingId: string,
    actor: ActorContext,
  ): Promise<ActionResult<Booking>>;
  rescheduleBooking(
    bookingId: string,
    next: { doctorId: string; startsAt: string; endsAt: string; approve?: boolean },
    actor: ActorContext,
  ): Promise<ActionResult<Booking>>;
  updateBookingStatus(
    bookingId: string,
    state: Extract<BookingState, "CONFIRMED" | "COMPLETED" | "CANCELLED">,
    actor: ActorContext,
  ): Promise<ActionResult<Booking>>;
  toggleBookingCheckIn(
    bookingId: string,
    checkedIn: boolean,
    actor: ActorContext,
  ): Promise<ActionResult<Booking>>;

  registerPatient(
    input: RegisterPatientInput,
    actor: ActorContext,
  ): Promise<ActionResult<Patient>>;
  updatePatient(
    patientId: string,
    patch: Partial<RegisterPatientInput>,
    actor: ActorContext,
  ): Promise<ActionResult<Patient>>;

  saveNoteDraft(
    input: SaveNoteInput,
    actor: ActorContext,
  ): Promise<ActionResult<ConsultationNote>>;
  approveAndLockNote(
    input: SaveNoteInput,
    actor: ActorContext,
  ): Promise<ActionResult<SignedNoteResult>>;

  createFollowUp(
    input: CreateFollowUpInput,
    actor: ActorContext,
  ): Promise<ActionResult<FollowUpTask>>;
  updateFollowUpStatus(
    taskId: string,
    state: FollowUpStatus,
    actor: ActorContext,
    outreachNote?: string,
  ): Promise<ActionResult<FollowUpTask>>;
  snoozeFollowUp(
    taskId: string,
    newDueAt: string,
    actor: ActorContext,
  ): Promise<ActionResult<FollowUpTask>>;
  updateAutomationRules(
    rules: ClinicAutomationRules,
    actor: ActorContext,
  ): Promise<ActionResult<ClinicAutomationRules>>;

  addDoctor(
    input: { displayName: string; specialty: Specialty; shiftLabel: string },
    actor: ActorContext,
  ): Promise<ActionResult<Doctor>>;
  updateDoctor(
    doctorId: string,
    patch: { displayName?: string; specialty?: Specialty; shiftLabel?: string },
    actor: ActorContext,
  ): Promise<ActionResult<Doctor>>;
  updateDoctorStatus(
    doctorId: string,
    status: DoctorStatus,
    actor: ActorContext,
  ): Promise<ActionResult<Doctor>>;
  archiveDoctor(
    doctorId: string,
    actor: ActorContext,
  ): Promise<ActionResult<{ id: string }>>;

  inviteStaff(
    email: string,
    role: StaffRole,
    actor: ActorContext,
  ): Promise<ActionResult<StaffInvitation>>;
  revokeInvitation(
    invitationId: string,
    actor: ActorContext,
  ): Promise<ActionResult<{ id: string }>>;
}
