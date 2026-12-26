export function isClerkPublishableKeyValid(value: string | undefined): boolean {
  const key = (value ?? "").trim();
  if (!key) return false;
  if (key.includes("replace") || key.includes("placeholder") || key.includes("xxx")) {
    return false;
  }
  return /^(pk_test_|pk_live_)[A-Za-z0-9+/=_-]{16,}$/.test(key);
}

export function isClerkSecretKeyValid(value: string | undefined): boolean {
  const key = (value ?? "").trim();
  if (!key) return false;
  if (key.includes("replace") || key.includes("placeholder") || key.includes("xxx")) {
    return false;
  }
  return /^(sk_test_|sk_live_)[A-Za-z0-9+/=_-]{16,}$/.test(key);
}

export const isClerkClientConfigured = isClerkPublishableKeyValid(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
);

export const clerkJwtTemplateName =
  process.env.NEXT_PUBLIC_CLERK_SUPABASE_JWT_TEMPLATE?.trim() || undefined;
