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
    <div className="w-full max-w-md rounded-2xl border border-[#7B2FFF]/30 bg-[#2A0F4F]/40 p-8 animate-pulse">
      <div className="h-6 w-36 rounded bg-[#7B2FFF]/30" />
      <div className="mt-6 h-10 w-full rounded-xl bg-black/50" />
      <div className="mt-4 h-10 w-full rounded-xl bg-black/50" />
      <div className="mt-6 h-11 w-full rounded-xl bg-[#7B2FFF]/40" />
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
