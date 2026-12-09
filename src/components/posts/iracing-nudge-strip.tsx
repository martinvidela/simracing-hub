"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

const HIDE_IRACING_NUDGE_KEY = "simuhub:hide-iracing-nudge";
const HIDE_IRACING_NUDGE_EVENT = "simuhub:hide-iracing-nudge-change";

let dismissedInMemory = false;

function subscribeIracingNudge(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(HIDE_IRACING_NUDGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(HIDE_IRACING_NUDGE_EVENT, callback);
  };
}

function getClientHiddenSnapshot(): boolean {
  if (dismissedInMemory) {
    return true;
  }

  try {
    return window.localStorage.getItem(HIDE_IRACING_NUDGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getServerHiddenSnapshot(): boolean {
  return true;
}

type IracingNudgeStripProps = {
  username: string;
};

export function IracingNudgeStrip({ username }: IracingNudgeStripProps) {
  const isHidden = useSyncExternalStore(
    subscribeIracingNudge,
    getClientHiddenSnapshot,
    getServerHiddenSnapshot,
  );

  if (isHidden) {
    return null;
  }

  function handleDismiss() {
    dismissedInMemory = true;
    try {
      window.localStorage.setItem(HIDE_IRACING_NUDGE_KEY, "1");
    } catch {
      // Modo privado / storage bloqueado: se oculta igualmente en memoria.
    }
    window.dispatchEvent(new Event(HIDE_IRACING_NUDGE_EVENT));
  }

  return (
    <div className="mb-2.5 flex items-center justify-between gap-3 border-b border-line py-2 text-sm">
      <p className="min-w-0 text-xs leading-snug text-muted sm:text-sm">
        ¿Corrés en iRacing? Sumá tu nombre de piloto para que te ubiquen en
        pista.{" "}
        <Link
          href={`/u/${encodeURIComponent(username)}?edit=1#iracing`}
          className="inline-flex min-h-[36px] items-center whitespace-nowrap font-medium text-accent transition-[color,transform] duration-150 hover:underline active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
        >
          Cargar en perfil →
        </Link>
      </p>

      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Ocultar aviso"
        title="Ocultar aviso"
        className="-mr-1.5 inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-base text-muted transition-[transform,color,background-color] duration-150 hover:bg-surface-2/60 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:h-8 sm:min-h-0 sm:w-8 sm:min-w-0"
      >
        ×
      </button>
    </div>
  );
}
