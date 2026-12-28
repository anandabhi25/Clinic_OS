import { parseWaitlistEntry } from "@/src/lib/domain/waitlist";
import { isSupabaseConfigured, supabase } from "@/src/lib/supabase";

export async function POST(request: Request) {
  const entry = parseWaitlistEntry(await request.json().catch(() => null));
  if (!entry.ok) return Response.json(entry, { status: 400 });
  if (!isSupabaseConfigured) {
    return Response.json({ ok: false, error: "The waiting list is not open yet." }, { status: 503 });
  }

  const { error } = await supabase.from("waitlist_signups").insert(entry.row);
  if (error) {
    console.error("waitlist insert failed", error.code); // never the details: they hold personal data
    return Response.json(
      { ok: false, error: "We could not save your details. Please try again." },
      { status: 502 },
    );
  }
  return Response.json({ ok: true });
}
