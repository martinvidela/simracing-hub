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
      className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3"
    >
      <p className="max-w-md font-mono text-[11px] leading-relaxed text-muted">
        {hasTwitchUsername
          ? "Detección automática vía Twitch (EventSub). Sincronizá para reflejar tu estado real ahora."
          : "Configurá tu usuario de Twitch en tu perfil para activar la detección automática."}
      </p>

      <button
        type="submit"
        disabled={isPending || !hasTwitchUsername}
        className="rounded-xl border border-accent bg-bg px-4 py-2 font-mono text-xs font-semibold text-fg transition hover:bg-accent hover:text-on-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPending ? "Sincronizando..." : "Sincronizar Twitch"}
      </button>

      {state.error && (
        <div
          role="alert"
          className="w-full rounded-lg border border-danger/50 bg-danger/10 px-3 py-2 text-xs text-danger"
        >
          {state.error}
        </div>
      )}

      {state.successMessage && !state.error && (
        <div
          role="status"
          className="w-full rounded-lg border border-accent bg-accent-soft px-3 py-2 text-xs text-fg"
        >
          {state.successMessage}
        </div>
      )}
    </form>
  );
}
