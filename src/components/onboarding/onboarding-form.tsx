"use client";

import { useActionState } from "react";
import {
  completeOnboarding,
  type OnboardingActionState,
} from "@/actions/profile";

const initialState: OnboardingActionState = {};

type OnboardingFormProps = {
  userEmail: string;
};

export function OnboardingForm({ userEmail }: OnboardingFormProps) {
  const [state, formAction, isPending] = useActionState(
    completeOnboarding,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-5">
      <div className="rounded-xl border border-[#7B2FFF]/30 bg-black/60 px-4 py-3">
        <p className="font-mono text-[11px] uppercase tracking-wider text-white/60">
          Cuenta verificada
        </p>
        <p className="mt-0.5 font-mono text-sm text-white">{userEmail}</p>
      </div>

      <div>
        <label
          htmlFor="username"
          className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-white/80"
        >
          Username de comunidad <span className="text-[#7B2FFF]">*</span>
        </label>
        <input
          id="username"
          name="username"
          type="text"
          required
          minLength={3}
          maxLength={24}
          placeholder="marto36"
          className="w-full rounded-xl border border-[#7B2FFF]/40 bg-black/80 px-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#7B2FFF] focus:outline-none focus:ring-2 focus:ring-[#7B2FFF]/40"
        />
        {state.fieldErrors?.username?.[0] && (
          <p className="mt-1.5 text-xs text-red-300">
            {state.fieldErrors.username[0]}
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor="twitchUsername"
          className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-white/80"
        >
          Usuario de Twitch{" "}
          <span className="font-sans text-[11px] normal-case text-white/50">
            (opcional)
          </span>
        </label>
        <input
          id="twitchUsername"
          name="twitchUsername"
          type="text"
          maxLength={25}
          placeholder="marto36"
          className="w-full rounded-xl border border-[#7B2FFF]/40 bg-black/80 px-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#7B2FFF] focus:outline-none focus:ring-2 focus:ring-[#7B2FFF]/40"
        />
        <p className="mt-1 text-xs text-white/50">
          Dejalo vacío si no hacés streams.
        </p>
        {state.fieldErrors?.twitchUsername?.[0] && (
          <p className="mt-1.5 text-xs text-red-300">
            {state.fieldErrors.twitchUsername[0]}
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor="iracingName"
          className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-white/80"
        >
          Nombre en iRacing{" "}
          <span className="font-sans text-[11px] normal-case text-white/50">
            (opcional)
          </span>
        </label>
        <input
          id="iracingName"
          name="iracingName"
          type="text"
          maxLength={50}
          placeholder="Martin Garcia"
          className="w-full rounded-xl border border-[#7B2FFF]/40 bg-black/80 px-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#7B2FFF] focus:outline-none focus:ring-2 focus:ring-[#7B2FFF]/40"
        />
        {state.fieldErrors?.iracingName?.[0] && (
          <p className="mt-1.5 text-xs text-red-300">
            {state.fieldErrors.iracingName[0]}
          </p>
        )}
      </div>

      {state.error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/50 bg-red-950/50 px-4 py-3 text-sm text-red-200"
        >
          {state.error}
        </div>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-xl bg-[#7B2FFF] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#8E4DFF] focus:outline-none focus:ring-2 focus:ring-[#7B2FFF] focus:ring-offset-2 focus:ring-offset-black disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "Guardando licencia de piloto..." : "Completar perfil"}
      </button>
    </form>
  );
}
