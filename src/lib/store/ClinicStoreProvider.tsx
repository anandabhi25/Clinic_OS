"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useAuth } from "@/src/components/AuthGate";
import {
  createClerkSupabaseClient,
  isSupabaseConfigured,
} from "@/src/lib/supabase";
import type {
  ActionResult,
  AuditEntry,
  Booking,
  BookingState,
  ClinicAutomationRules,
  ClinicWorkspace,
  ConsultationNote,
  Doctor,
  DoctorStatus,
  FollowUpStatus,
  FollowUpTask,
  Patient,
  Specialty,
  StaffInvitation,
  StaffRole,
} from "@/src/lib/types";
import {
  DEFAULT_AUTOMATION_RULES,
  type ActorContext,
  type ClinicRepository,
  type ClinicSnapshot,
  type CreateBookingInput,
  type CreateFollowUpInput,
  type RegisterPatientInput,
  type SaveNoteInput,
} from "./clinic-repository";
import { createSandboxRepository } from "./sandbox-repository";
import { createSupabaseRepository } from "./supabase-repository";

type ClinicStoreContextValue = {
  storageMode: "supabase" | "sandbox";
  loading: boolean;
  loadError: string | null;
  workspace: ClinicWorkspace;
  actor: ActorContext;
  doctors: Doctor[];
  patients: Patient[];
  bookings: Booking[];
  notes: ConsultationNote[];
  followUps: FollowUpTask[];
  invitations: StaffInvitation[];
  auditLog: AuditEntry[];
  automationRules: ClinicAutomationRules;
  refresh: () => Promise<void>;

  createBooking: (input: CreateBookingInput) => Promise<ActionResult<Booking>>;
  approveBooking: (bookingId: string) => Promise<ActionResult<Booking>>;
  rejectBooking: (bookingId: string, reason: string) => Promise<ActionResult<Booking>>;
  returnBookingToReview: (bookingId: string) => Promise<ActionResult<Booking>>;
  rescheduleBooking: (
    bookingId: string,
    next: { doctorId: string; startsAt: string; endsAt: string; approve?: boolean },
  ) => Promise<ActionResult<Booking>>;
  updateBookingStatus: (
    bookingId: string,
    state: Extract<BookingState, "CONFIRMED" | "COMPLETED" | "CANCELLED">,
  ) => Promise<ActionResult<Booking>>;
  toggleBookingCheckIn: (
    bookingId: string,
    checkedIn: boolean,
  ) => Promise<ActionResult<Booking>>;

  registerPatient: (input: RegisterPatientInput) => Promise<ActionResult<Patient>>;
  updatePatient: (
    patientId: string,
    patch: Partial<RegisterPatientInput>,
  ) => Promise<ActionResult<Patient>>;

  saveNoteDraft: (input: SaveNoteInput) => Promise<ActionResult<ConsultationNote>>;
  approveAndLockNote: (
    input: SaveNoteInput,
  ) => Promise<ActionResult<{ note: ConsultationNote; createdFollowUp: FollowUpTask | null }>>;

  createFollowUp: (input: CreateFollowUpInput) => Promise<ActionResult<FollowUpTask>>;
  updateFollowUpStatus: (
    taskId: string,
    state: FollowUpStatus,
    outreachNote?: string,
  ) => Promise<ActionResult<FollowUpTask>>;
  snoozeFollowUp: (
    taskId: string,
    newDueAt: string,
  ) => Promise<ActionResult<FollowUpTask>>;
  updateAutomationRules: (
    rules: ClinicAutomationRules,
  ) => Promise<ActionResult<ClinicAutomationRules>>;

  addDoctor: (input: {
    displayName: string;
    specialty: Specialty;
    shiftLabel: string;
  }) => Promise<ActionResult<Doctor>>;
  updateDoctor: (
    doctorId: string,
    patch: { displayName?: string; specialty?: Specialty; shiftLabel?: string },
  ) => Promise<ActionResult<Doctor>>;
  updateDoctorStatus: (
    doctorId: string,
    status: DoctorStatus,
  ) => Promise<ActionResult<Doctor>>;
  archiveDoctor: (doctorId: string) => Promise<ActionResult<{ id: string }>>;

  inviteStaff: (
    email: string,
    role: StaffRole,
  ) => Promise<ActionResult<StaffInvitation>>;
  revokeInvitation: (invitationId: string) => Promise<ActionResult<{ id: string }>>;

  resetSandboxData?: () => void;
  clearSandboxToEmpty?: () => void;
};

const ClinicStoreContext = createContext<ClinicStoreContextValue | null>(null);

export function useClinicStore(): ClinicStoreContextValue {
  const ctx = useContext(ClinicStoreContext);
  if (!ctx) throw new Error("useClinicStore must be used inside ClinicStoreProvider");
  return ctx;
}

const SANDBOX_STORAGE_KEY = "saarthi.clinic.sandbox.v2";

export function ClinicStoreProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { mode: authMode, user, getSupabaseToken } = useAuth();
  const useLiveSupabase = authMode === "clerk" && isSupabaseConfigured;

  const sandboxRepo = useMemo(
    () =>
      createSandboxRepository({
        seed: "demo",
        storageKey: SANDBOX_STORAGE_KEY,
        clinicName: user.clinicName,
        role: user.requestedRole,
      }),
    // Recreate only when user switches away from sandbox or changes clinic name
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [useLiveSupabase, user.clinicName],
  );

  useEffect(() => {
    if (!useLiveSupabase) {
      sandboxRepo.syncRole(user.requestedRole, user.clinicName);
    }
  }, [sandboxRepo, useLiveSupabase, user.clinicName, user.requestedRole]);

  const repo: ClinicRepository = useMemo(() => {
    if (useLiveSupabase) {
      const client = createClerkSupabaseClient(getSupabaseToken);
      if (client) {
        return createSupabaseRepository(client, {
          fullName: user.fullName,
          email: user.email,
          clinicName: user.clinicName,
          requestedRole: user.requestedRole,
        });
      }
    }
    return sandboxRepo;
  }, [
    getSupabaseToken,
    sandboxRepo,
    useLiveSupabase,
    user.clinicName,
    user.email,
    user.fullName,
    user.requestedRole,
  ]);

  const [snapshot, setSnapshot] = useState<ClinicSnapshot>({
    workspace: {
      clinicId: "",
      clinicName: user.clinicName,
      timezone: "Asia/Kolkata",
      role: user.requestedRole,
      isOwner: user.requestedRole === "ADMINISTRATOR",
    },
    doctors: [],
    patients: [],
    bookings: [],
    notes: [],
    followUps: [],
    invitations: [],
    auditLog: [],
    automationRules: { ...DEFAULT_AUTOMATION_RULES },
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const result = await repo.loadAll();
    if (result.ok) {
      setSnapshot(result.data);
    } else {
      setLoadError(result.error);
    }
    setLoading(false);
  }, [repo]);

  useEffect(() => {
    let active = true;
    async function loadInitial() {
      const result = await repo.loadAll();
      if (!active) return;
      if (result.ok) {
        setSnapshot(result.data);
        setLoadError(null);
      } else {
        setLoadError(result.error);
      }
      setLoading(false);
    }
    void loadInitial();
    return () => {
      active = false;
    };
  }, [repo, user.requestedRole]);

  const actor = useMemo<ActorContext>(
    () => ({
      id: user.id,
      name: user.fullName,
      role: snapshot.workspace.role,
    }),
    [snapshot.workspace.role, user.fullName, user.id],
  );

  const runAndSync = useCallback(
    async <T,>(action: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> => {
      const res = await action();
      if (res.ok) {
        const reloaded = await repo.loadAll();
        if (reloaded.ok) setSnapshot(reloaded.data);
      }
      return res;
    },
    [repo],
  );

  const value = useMemo<ClinicStoreContextValue>(
    () => ({
      storageMode: repo.mode,
      loading,
      loadError,
      workspace: snapshot.workspace,
      actor,
      doctors: snapshot.doctors,
      patients: snapshot.patients,
      bookings: snapshot.bookings,
      notes: snapshot.notes,
      followUps: snapshot.followUps,
      invitations: snapshot.invitations,
      auditLog: snapshot.auditLog,
      automationRules: snapshot.automationRules,
      refresh,

      createBooking: (input) => runAndSync(() => repo.createBooking(input, actor)),
      approveBooking: (id) => runAndSync(() => repo.approveBooking(id, actor)),
      rejectBooking: (id, reason) =>
        runAndSync(() => repo.rejectBooking(id, reason, actor)),
      returnBookingToReview: (id) =>
        runAndSync(() => repo.returnBookingToReview(id, actor)),
      rescheduleBooking: (id, next) =>
        runAndSync(() => repo.rescheduleBooking(id, next, actor)),
      updateBookingStatus: (id, nextState) =>
        runAndSync(() => repo.updateBookingStatus(id, nextState, actor)),
      toggleBookingCheckIn: (id, checkedIn) =>
        runAndSync(() => repo.toggleBookingCheckIn(id, checkedIn, actor)),

      registerPatient: (input) =>
        runAndSync(() => repo.registerPatient(input, actor)),
      updatePatient: (id, patch) =>
        runAndSync(() => repo.updatePatient(id, patch, actor)),

      saveNoteDraft: (input) => runAndSync(() => repo.saveNoteDraft(input, actor)),
      approveAndLockNote: (input) =>
        runAndSync(() => repo.approveAndLockNote(input, actor)),

      createFollowUp: (input) =>
        runAndSync(() => repo.createFollowUp(input, actor)),
      updateFollowUpStatus: (id, state, note) =>
        runAndSync(() => repo.updateFollowUpStatus(id, state, actor, note)),
      snoozeFollowUp: (id, newDueAt) =>
        runAndSync(() => repo.snoozeFollowUp(id, newDueAt, actor)),
      updateAutomationRules: (rules) =>
        runAndSync(() => repo.updateAutomationRules(rules, actor)),

      addDoctor: (input) => runAndSync(() => repo.addDoctor(input, actor)),
      updateDoctor: (id, patch) =>
        runAndSync(() => repo.updateDoctor(id, patch, actor)),
      updateDoctorStatus: (id, status) =>
        runAndSync(() => repo.updateDoctorStatus(id, status, actor)),
      archiveDoctor: (id) => runAndSync(() => repo.archiveDoctor(id, actor)),

      inviteStaff: (email, role) =>
        runAndSync(() => repo.inviteStaff(email, role, actor)),
      revokeInvitation: (id) =>
        runAndSync(() => repo.revokeInvitation(id, actor)),

      resetSandboxData:
        repo.mode === "sandbox"
          ? () => {
              const next = sandboxRepo.resetDemo();
              setSnapshot(next);
            }
          : undefined,
      clearSandboxToEmpty:
        repo.mode === "sandbox"
          ? () => {
              const next = sandboxRepo.clearToEmpty();
              setSnapshot(next);
            }
          : undefined,
    }),
    [actor, loadError, loading, refresh, repo, runAndSync, sandboxRepo, snapshot],
  );

  return (
    <ClinicStoreContext.Provider value={value}>
      {children}
    </ClinicStoreContext.Provider>
  );
}
