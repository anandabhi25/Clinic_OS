"use client";

import { ClerkProvider } from "@clerk/nextjs";
import { isClerkClientConfigured } from "@/src/lib/clerk-config";

export function AppClerkProvider({ children }: { children: React.ReactNode }) {
  if (!isClerkClientConfigured) {
    return <>{children}</>;
  }
  return (
    <ClerkProvider
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/app"
      signUpFallbackRedirectUrl="/app"
    >
      {children}
    </ClerkProvider>
  );
}
