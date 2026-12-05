import { Suspense } from "react";
import { redirect } from "next/navigation";
import { signOutAction } from "@/actions/auth";
import { OnboardingForm } from "@/components/onboarding/onboarding-form";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

async function OnboardingGate() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const existingProfile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { id: true },
  });

  if (existingProfile) {
    redirect("/");
  }

  return (
    <div className="w-full max-w-lg rounded-2xl border border-[#7B2FFF]/40 bg-[#2A0F4F]/60 p-6 shadow-[0_0_50px_-15px_rgba(123,47,255,0.5)] backdrop-blur-md sm:p-8">
      <div className="mb-6 flex items-start justify-between gap-4 border-b border-[#7B2FFF]/30 pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#7B2FFF]">
            Driver Registration
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            Configurá tu perfil de piloto
          </h1>
          <p className="mt-1 text-sm text-white/70">
            Último paso antes de entrar al paddock de Simracing Hub.
          </p>
        </div>

        <form action={signOutAction}>
          <button
            type="submit"
            className="rounded-lg border border-[#7B2FFF]/40 bg-black/60 px-3 py-1.5 font-mono text-xs text-white/80 transition hover:border-[#7B2FFF] hover:text-white"
          >
            Salir
          </button>
        </form>
      </div>

      <OnboardingForm userEmail={user.email ?? "Piloto autenticado"} />
    </div>
  );
}

function OnboardingSkeleton() {
  return (
    <div className="w-full max-w-lg rounded-2xl border border-[#7B2FFF]/30 bg-[#2A0F4F]/40 p-8 animate-pulse">
      <div className="h-6 w-48 rounded bg-[#7B2FFF]/30" />
      <div className="mt-6 h-14 w-full rounded-xl bg-black/50" />
      <div className="mt-4 h-10 w-full rounded-xl bg-black/50" />
      <div className="mt-4 h-10 w-full rounded-xl bg-black/50" />
      <div className="mt-6 h-11 w-full rounded-xl bg-[#7B2FFF]/40" />
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <Suspense fallback={<OnboardingSkeleton />}>
        <OnboardingGate />
      </Suspense>
    </main>
  );
}
