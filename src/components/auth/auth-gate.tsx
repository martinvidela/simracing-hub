import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LoginForm } from "@/components/auth/login-form";
import { sanitizeNextPath } from "@/lib/auth-redirect";
import { createClient } from "@/lib/supabase/server";

type AuthMode = "login" | "register";

type AuthGateProps = {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
  defaultMode: AuthMode;
};

export async function AuthGate({
  searchParamsPromise,
  defaultMode,
}: AuthGateProps) {
  await connection();

  const resolvedSearchParams = await searchParamsPromise;
  const rawNext = Array.isArray(resolvedSearchParams.next)
    ? resolvedSearchParams.next[0]
    : resolvedSearchParams.next;
  const rawError = Array.isArray(resolvedSearchParams.error)
    ? resolvedSearchParams.error[0]
    : resolvedSearchParams.error;
  const rawMode = Array.isArray(resolvedSearchParams.mode)
    ? resolvedSearchParams.mode[0]
    : resolvedSearchParams.mode;

  const nextPath = sanitizeNextPath(rawNext);
  const initialMode: AuthMode =
    rawMode === "register"
      ? "register"
      : rawMode === "login"
        ? "login"
        : defaultMode;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect(nextPath);
  }

  const initialOAuthError =
    rawError === "oauth"
      ? "No se pudo completar el inicio de sesión con Twitch. Probá nuevamente."
      : null;

  return (
    <LoginForm
      key={initialMode}
      initialMode={initialMode}
      nextPath={nextPath}
      initialOAuthError={initialOAuthError}
    />
  );
}

export function AuthSkeleton() {
  return (
    <div className="w-full max-w-sm animate-pulse space-y-5">
      <div className="h-7 w-52 rounded bg-surface" />
      <div className="h-11 w-full rounded-xl bg-accent/40" />
      <div className="h-3 w-48 mx-auto rounded bg-surface" />
      <div className="h-px w-full bg-line" />
      <div className="space-y-4">
        <div className="h-11 w-full rounded-xl bg-surface" />
        <div className="h-11 w-full rounded-xl bg-surface" />
        <div className="h-11 w-full rounded-xl bg-surface-2" />
      </div>
    </div>
  );
}
