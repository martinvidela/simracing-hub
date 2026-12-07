import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { signOutAction } from "@/actions/auth";
import { OnboardingForm } from "@/components/onboarding/onboarding-form";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { cleanHandle, getTwitchIdentity } from "@/lib/twitch-identity";

async function OnboardingGate() {
  await connection();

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

  const twitchIdentity = getTwitchIdentity(user);
  const defaultUsername = twitchIdentity?.twitchUsername
    ? cleanHandle(twitchIdentity.twitchUsername) ?? ""
    : "";
  const defaultTwitchUsername = twitchIdentity?.twitchUsername ?? "";

  return (
    <div className="w-full max-w-lg rounded-2xl border border-line bg-surface p-6 shadow-glow backdrop-blur-md sm:p-8">
      <div className="mb-6 flex items-start justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-accent">
            Driver Registration
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-fg">
            Configurá tu perfil de piloto
          </h1>
          <p className="mt-1 text-sm text-muted">
            Último paso antes de entrar al paddock de SimuHub.
          </p>
        </div>

        <form action={signOutAction}>
          <button
            type="submit"
            className="rounded-lg border border-line bg-surface-2 px-3 py-1.5 font-mono text-xs text-fg transition hover:border-accent hover:text-fg"
          >
            Salir
          </button>
        </form>
      </div>

      <OnboardingForm
        userEmail={
          user.email ||
          (defaultTwitchUsername
            ? `@${defaultTwitchUsername}`
            : "Piloto autenticado")
        }
        defaultUsername={defaultUsername}
        defaultTwitchUsername={defaultTwitchUsername}
      />
    </div>
  );
}

function OnboardingSkeleton() {
  return (
    <div className="w-full max-w-lg rounded-2xl border border-line bg-surface p-8 animate-pulse">
      <div className="h-6 w-48 rounded bg-accent-soft" />
      <div className="mt-6 h-14 w-full rounded-xl bg-surface-2" />
      <div className="mt-4 h-10 w-full rounded-xl bg-surface-2" />
      <div className="mt-4 h-10 w-full rounded-xl bg-surface-2" />
      <div className="mt-6 h-11 w-full rounded-xl bg-accent/40" />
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
