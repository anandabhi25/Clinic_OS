export type TimeRange = {
  startsAt: string;
  endsAt: string;
};

export type CalendarBusyInterval = TimeRange & {
  externalEventId?: string;
};

export interface CalendarProvider {
  getBusyIntervals(input: {
    calendarId: string;
    range: TimeRange;
    timezone: string;
  }): Promise<CalendarBusyInterval[]>;
  createApprovedEvent(input: {
    calendarId: string;
    bookingId: string;
    patientDisplayName: string;
    doctorDisplayName: string;
    range: TimeRange;
    timezone: string;
    idempotencyKey: string;
  }): Promise<{ externalEventId: string; htmlLink?: string }>;
  cancelEvent(input: {
    calendarId: string;
    externalEventId: string;
    idempotencyKey: string;
  }): Promise<void>;
}

export type TelephonySession = {
  providerSessionId: string;
  fromE164: string;
  direction: "INBOUND" | "OUTBOUND";
  startedAt: string;
};

export interface TelephonyProvider {
  verifyWebhook(headers: Headers, rawBody: string): Promise<boolean>;
  openMediaSession(session: TelephonySession): Promise<{
    websocketUrl: string;
    expiresAt: string;
  }>;
  requestHumanTransfer(input: {
    providerSessionId: string;
    destinationE164: string;
  }): Promise<void>;
}

export interface SpeechProvider {
  createStreamingSession(input: {
    languages: Array<"hi" | "en-IN">;
    vocabulary: string[];
    diarize: boolean;
  }): Promise<{
    sessionId: string;
    websocketUrl: string;
    expiresAt: string;
  }>;
}

export interface VideoProvider {
  createRoom(input: {
    encounterId: string;
    expiresAt: string;
    recordingMode: "OFF" | "RAW_TRACKS";
    storageTarget?: string;
  }): Promise<{
    externalRoomId: string;
    doctorToken: string;
    patientToken: string;
    roomUrl: string;
  }>;
  deleteRecording(input: {
    externalRecordingId: string;
    idempotencyKey: string;
  }): Promise<void>;
}

export interface MessagingProvider {
  sendApprovedTemplate(input: {
    toE164: string;
    templateName: string;
    language: "hi" | "en";
    parameters: Record<string, string>;
    idempotencyKey: string;
  }): Promise<{ externalMessageId: string; state: "ACCEPTED" }>;
}

export interface SmsProvider {
  sendTemplate(input: {
    toE164: string;
    templateName: string;
    language: "hi" | "en";
    parameters: Record<string, string>;
    idempotencyKey: string;
  }): Promise<{ externalMessageId: string; state: "ACCEPTED" | "QUEUED" }>;
}

export type StructuredClinicalDraft = {
  chiefComplaint: string;
  history: string;
  relevantNegatives: string[];
  examination: string[];
  workingDiagnoses: Array<{ text: string; source: "DOCTOR" | "TRANSCRIPT" }>;
  prescriptionDraft: Array<{
    medicine: string;
    dose: string;
    frequency: string;
    duration: string;
  }>;
  testsOrReferrals: string[];
  patientInstructions: string[];
  followUp: {
    date: string | null;
    intervalDays: number | null;
    reason: string;
    confidence: number;
  };
  provenance: Array<{ field: string; transcriptSegmentIds: string[] }>;
};

export interface ClinicalAIProvider {
  draftClinicalSummary(input: {
    specialty: "DERMATOLOGY" | "ORTHOPAEDICS";
    diarizedTranscript: Array<{
      id: string;
      speaker: "DOCTOR" | "PATIENT";
      text: string;
      startsAtMs: number;
      endsAtMs: number;
    }>;
  }): Promise<StructuredClinicalDraft>;
}
