import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
const rawPublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";

export const isSupabaseConfigured = Boolean(
  rawUrl &&
    rawPublishableKey &&
    !rawUrl.includes("your-project.supabase.co") &&
    !rawPublishableKey.includes("replace-me"),
);

export const supabaseConfig = {
  url: rawUrl,
  publishableKey: rawPublishableKey,
  isConfigured: isSupabaseConfigured,
} as const;

/**
 * Creates a Supabase client authenticated via a Clerk session token using
 * Supabase's native Third-Party Auth integration (no shared JWT secret).
 */
export function createClerkSupabaseClient(
  getAccessToken: () => Promise<string | null>,
): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  return createClient(rawUrl, rawPublishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    accessToken: async () => (await getAccessToken()) ?? null,
  });
}

// Legacy browser client kept only while migrating AuthGate to Clerk in PR 2.
// Never falls back to any dead or hardcoded Supabase project.
export const supabase: SupabaseClient = createClient(
  isSupabaseConfigured ? rawUrl : "https://unconfigured.supabase.invalid",
  isSupabaseConfigured ? rawPublishableKey : "unconfigured-publishable-key",
  {
    auth: {
      persistSession: isSupabaseConfigured,
      autoRefreshToken: isSupabaseConfigured,
      detectSessionInUrl: isSupabaseConfigured,
      flowType: "pkce",
    },
  },
);

export const authProviderAvailability = {
  email: isSupabaseConfigured,
  google: false,
  phone: false,
} as const;
