import {
  MockCalendarProvider,
  MockClinicalAIProvider,
  MockMessagingProvider,
  MockSmsProvider,
  MockSpeechProvider,
  MockTelephonyProvider,
  MockVideoProvider,
} from "./mock";

// Production composition replaces one adapter at a time without changing core
// booking, encounter, or follow-up workflows.
export const integrations = {
  calendar: new MockCalendarProvider(),
  clinicalAI: new MockClinicalAIProvider(),
  messaging: new MockMessagingProvider(),
  sms: new MockSmsProvider(),
  speech: new MockSpeechProvider(),
  telephony: new MockTelephonyProvider(),
  video: new MockVideoProvider(),
};

// Follow-up/booking reminders should prefer WhatsApp and fall back to SMS
// when WhatsApp delivery fails or the patient has no WhatsApp consent on
// file — important for Tier 2/3 clinics where WhatsApp Business approval is
// often pending and feature phones are still common.
export async function sendReminderWithFallback(input: {
  toE164: string;
  templateName: string;
  language: "hi" | "en";
  parameters: Record<string, string>;
  idempotencyKey: string;
  whatsappConsent: boolean;
}) {
  if (input.whatsappConsent) {
    try {
      const result = await integrations.messaging.sendApprovedTemplate(input);
      return { channel: "WHATSAPP" as const, ...result };
    } catch {
      // fall through to SMS
    }
  }
  const result = await integrations.sms.sendTemplate(input);
  return { channel: "SMS" as const, ...result };
}

export * from "./contracts";
