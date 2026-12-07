"use client";

import { useActionState } from "react";
import {
  syncMyTwitchStatus,
  type SyncTwitchActionState,
} from "@/actions/stream";

const initialState: SyncTwitchActionState = {};

type SyncTwitchButtonProps = {
  hasTwitchUsername: boolean;
};

export function SyncTwitchButton({ hasTwitchUsername }: SyncTwitchButtonProps) {
  const [state, formAction, isPending] = useActionState(
    syncMyTwitchStatus,
    initialState,
  );

  return (
    <form
      action={formAction}
      className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#7B2FFF]/30 bg-[#2A0F4F]/40 px-4 py-3"
    >
      <p className="max-w-md font-mono text-[11px] leading-relaxed text-white/65">
        {hasTwitchUsername
          ? "Detección automática vía Twitch (EventSub). Sincronizá para reflejar tu estado real ahora."
          : "Configurá tu usuario de Twitch en tu perfil para activar la detección automática."}
      </p>

      <button
        type="submit"
        disabled={isPending || !hasTwitchUsername}
        className="rounded-xl border border-[#7B2FFF] bg-black px-4 py-2 font-mono text-xs font-semibold text-white transition hover:bg-[#7B2FFF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2FFF] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPending ? "Sincronizando..." : "Sincronizar Twitch"}
      </button>

      {state.error && (
        <div
          role="alert"
          className="w-full rounded-lg border border-red-500/50 bg-red-950/50 px-3 py-2 text-xs text-red-200"
        >
          {state.error}
        </div>
      )}

      {state.successMessage && !state.error && (
        <div
          role="status"
          className="w-full rounded-lg border border-[#7B2FFF] bg-[#7B2FFF]/20 px-3 py-2 text-xs text-white"
        >
          {state.successMessage}
        </div>
      )}
    </form>
  );
}
