"use client";

import { useActionState } from "react";
import {
  completeOnboarding,
  type OnboardingActionState,
} from "@/actions/profile";

const initialState: OnboardingActionState = {};

type OnboardingFormProps = {
  userEmail: string;
  defaultUsername?: string;
  defaultTwitchUsername?: string;
};

export function OnboardingForm({
  userEmail,
  defaultUsername = "",
  defaultTwitchUsername = "",
}: OnboardingFormProps) {
  const [state, formAction, isPending] = useActionState(
    completeOnboarding,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-5">
      <div className="rounded-xl border border-line bg-surface-2 px-4 py-3">
        <p className="font-mono text-[11px] uppercase tracking-wider text-muted">
          Cuenta verificada
        </p>
        <p className="mt-0.5 font-mono text-sm text-fg">{userEmail}</p>
      </div>

      <div>
        <label
          htmlFor="username"
          className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-fg"
        >
          Username de comunidad <span className="text-accent">*</span>
        </label>
        <input
          id="username"
          name="username"
          type="text"
          required
          minLength={3}
          maxLength={24}
          defaultValue={defaultUsername}
          placeholder="marto36"
          className="w-full rounded-xl border border-line bg-surface-2 px-4 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
        />
        {state.fieldErrors?.username?.[0] && (
          <p className="mt-1.5 text-xs text-danger">
            {state.fieldErrors.username[0]}
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor="twitchUsername"
          className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-fg"
        >
          Usuario de Twitch{" "}
          <span className="font-sans text-[11px] normal-case text-muted">
            (opcional)
          </span>
        </label>
        <input
          id="twitchUsername"
          name="twitchUsername"
          type="text"
          maxLength={25}
          defaultValue={defaultTwitchUsername}
          placeholder="marto36"
          className="w-full rounded-xl border border-line bg-surface-2 px-4 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
        />
        <p className="mt-1 text-xs text-muted">
          Dejalo vacío si no hacés streams.
        </p>
        {state.fieldErrors?.twitchUsername?.[0] && (
          <p className="mt-1.5 text-xs text-danger">
            {state.fieldErrors.twitchUsername[0]}
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor="iracingName"
          className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-fg"
        >
          Nombre en iRacing{" "}
          <span className="font-sans text-[11px] normal-case text-muted">
            (opcional)
          </span>
        </label>
        <input
          id="iracingName"
          name="iracingName"
          type="text"
          maxLength={50}
          placeholder="Martin Garcia"
          className="w-full rounded-xl border border-line bg-surface-2 px-4 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
        />
        {state.fieldErrors?.iracingName?.[0] && (
          <p className="mt-1.5 text-xs text-danger">
            {state.fieldErrors.iracingName[0]}
          </p>
        )}
      </div>

      {state.error && (
        <div
          role="alert"
          className="rounded-xl border border-danger/50 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          {state.error}
        </div>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-on-accent transition hover:bg-accent/85 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "Guardando licencia de piloto..." : "Completar perfil"}
      </button>
    </form>
  );
}
