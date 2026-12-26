import type {
  CalendarProvider,
  ClinicalAIProvider,
  MessagingProvider,
  SmsProvider,
  SpeechProvider,
  StructuredClinicalDraft,
  TelephonyProvider,
  VideoProvider,
} from "./contracts";

function deterministicId(prefix: string, key: string) {
  let hash = 0;
  for (const character of key) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return `${prefix}_${hash.toString(16).padStart(8, "0")}`;
}

export class MockCalendarProvider implements CalendarProvider {
  async getBusyIntervals() {
    return [];
  }

  async createApprovedEvent(input: Parameters<CalendarProvider["createApprovedEvent"]>[0]) {
    return {
      externalEventId: deterministicId("gcal", input.idempotencyKey),
      htmlLink: "https://calendar.google.com/",
    };
  }

  async cancelEvent() {}
}

export class MockTelephonyProvider implements TelephonyProvider {
  async verifyWebhook() {
    return true;
  }

  async openMediaSession(session: Parameters<TelephonyProvider["openMediaSession"]>[0]) {
    return {
      websocketUrl: `wss://example.invalid/mock/${session.providerSessionId}`,
      expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
    };
  }

  async requestHumanTransfer() {}
}

export class MockSpeechProvider implements SpeechProvider {
  async createStreamingSession() {
    return {
      sessionId: deterministicId("speech", new Date().toISOString().slice(0, 13)),
      websocketUrl: "wss://example.invalid/mock-speech",
      expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
    };
  }
}

export class MockVideoProvider implements VideoProvider {
  async createRoom(input: Parameters<VideoProvider["createRoom"]>[0]) {
    return {
      externalRoomId: deterministicId("room", input.encounterId),
      doctorToken: "mock-doctor-token",
      patientToken: "mock-patient-token",
      roomUrl: "https://example.invalid/mock-consultation",
    };
  }

  async deleteRecording() {}
}

export class MockMessagingProvider implements MessagingProvider {
  async sendApprovedTemplate(input: Parameters<MessagingProvider["sendApprovedTemplate"]>[0]) {
    return {
      externalMessageId: deterministicId("wamid", input.idempotencyKey),
      state: "ACCEPTED" as const,
    };
  }
}

// Provider-neutral SMS fallback. WhatsApp Business API approval and template
// review is slow for small Tier 2/3 clinics, so follow-up and booking
// confirmations should be able to fall back to plain SMS via an Indian
// aggregator (MSG91 / Textlocal / Twilio) without changing calling code.
// Swap this mock for a real adapter behind `SmsProvider` once a vendor and
// DLT-registered sender ID are in place (see .env.example: SMS_PROVIDER).
export class MockSmsProvider implements SmsProvider {
  async sendTemplate(input: Parameters<SmsProvider["sendTemplate"]>[0]) {
    return {
      externalMessageId: deterministicId("sms", input.idempotencyKey),
      state: "ACCEPTED" as const,
    };
  }
}

export class MockClinicalAIProvider implements ClinicalAIProvider {
  async draftClinicalSummary(): Promise<StructuredClinicalDraft> {
    return {
      chiefComplaint: "Itchy rash over both forearms for three days.",
      history: "Localized pruritic erythematous rash. Drafted from the demo transcript.",
      relevantNegatives: ["No breathing difficulty stated", "No facial swelling stated"],
      examination: [],
      workingDiagnoses: [],
      prescriptionDraft: [],
      testsOrReferrals: [],
      patientInstructions: [],
      followUp: {
        date: null,
        intervalDays: 14,
        reason: "Review response to doctor-approved treatment",
        confidence: 0.91,
      },
      provenance: [{ field: "chiefComplaint", transcriptSegmentIds: ["segment-demo-1"] }],
    };
  }
}
