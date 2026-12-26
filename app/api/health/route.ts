import {
  isClerkPublishableKeyValid,
  isClerkSecretKeyValid,
} from "@/src/lib/clerk-config";
import { isSupabaseConfigured } from "@/src/lib/supabase";

export async function GET() {
  const clerkReady =
    isClerkPublishableKeyValid(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) &&
    isClerkSecretKeyValid(process.env.CLERK_SECRET_KEY);

  return Response.json({
    name: "saarthi-clinic-os",
    status: "healthy",
    mode: process.env.APP_ENV ?? "local",
    auth: clerkReady ? "clerk" : "sandbox",
    database: isSupabaseConfigured ? "supabase" : "sandbox",
    adapters: {
      calendar: process.env.GOOGLE_SHARED_CALENDAR_ID ? "configured" : "mock",
      messaging: process.env.META_WHATSAPP_PHONE_NUMBER_ID ? "configured" : "mock",
      sms: process.env.MSG91_AUTH_KEY || process.env.TWILIO_ACCOUNT_SID ? "configured" : "mock",
      telephony: process.env.EXOTEL_ACCOUNT_SID ? "configured" : "mock",
      video: process.env.DAILY_API_KEY ? "configured" : "mock",
    },
  });
}
