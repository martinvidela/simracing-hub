import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { createClient } from "@/lib/supabase/server";

async function LoginGate() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/");
  }

  return <LoginForm />;
}

function LoginSkeleton() {
  return (
    <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-8 animate-pulse">
      <div className="h-6 w-36 rounded bg-accent-soft" />
      <div className="mt-6 h-10 w-full rounded-xl bg-surface-2" />
      <div className="mt-4 h-10 w-full rounded-xl bg-surface-2" />
      <div className="mt-6 h-11 w-full rounded-xl bg-accent/40" />
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <Suspense fallback={<LoginSkeleton />}>
        <LoginGate />
      </Suspense>
    </main>
  );
}
