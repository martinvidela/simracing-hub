import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LoginForm } from "@/components/auth/login-form";
import { sanitizeNextPath } from "@/lib/auth-redirect";
import { createClient } from "@/lib/supabase/server";

type LoginGateProps = {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
};

async function LoginGate({ searchParamsPromise }: LoginGateProps) {
  await connection();

  const resolvedSearchParams = await searchParamsPromise;
  const rawNext = Array.isArray(resolvedSearchParams.next)
    ? resolvedSearchParams.next[0]
    : resolvedSearchParams.next;
  const rawError = Array.isArray(resolvedSearchParams.error)
    ? resolvedSearchParams.error[0]
    : resolvedSearchParams.error;

  const nextPath = sanitizeNextPath(rawNext);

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
      nextPath={nextPath}
      initialOAuthError={initialOAuthError}
    />
  );
}

function LoginSkeleton() {
  return (
    <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-8 animate-pulse">
      <div className="h-6 w-36 rounded bg-accent-soft" />
      <div className="mt-6 h-11 w-full rounded-xl bg-accent-soft" />
      <div className="mt-5 h-10 w-full rounded-xl bg-surface-2" />
      <div className="mt-4 h-10 w-full rounded-xl bg-surface-2" />
      <div className="mt-6 h-11 w-full rounded-xl bg-accent/40" />
    </div>
  );
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <Suspense fallback={<LoginSkeleton />}>
        <LoginGate searchParamsPromise={props.searchParams} />
      </Suspense>
    </main>
  );
}
