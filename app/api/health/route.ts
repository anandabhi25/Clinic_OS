export async function GET() {
  return Response.json({
    name: "saarthi-clinic-os",
    status: "healthy",
    mode: process.env.APP_ENV ?? "local",
    adapters: {
      calendar: process.env.GOOGLE_SHARED_CALENDAR_ID ? "configured" : "mock",
      messaging: process.env.META_WHATSAPP_PHONE_NUMBER_ID ? "configured" : "mock",
      telephony: process.env.EXOTEL_ACCOUNT_SID ? "configured" : "mock",
      video: process.env.DAILY_API_KEY ? "configured" : "mock",
    },
  });
}
