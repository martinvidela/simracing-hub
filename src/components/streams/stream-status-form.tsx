"use client";

import { useActionState, useState } from "react";
import {
  updateStreamStatus,
  type StreamActionState,
} from "@/actions/stream";

const initialState: StreamActionState = {};

type StreamStatusFormProps = {
  initialIsLive: boolean;
  initialStreamTitle: string | null;
  initialGameName: string | null;
};

export function StreamStatusForm({
  initialIsLive,
  initialStreamTitle,
  initialGameName,
}: StreamStatusFormProps) {
  const [state, formAction, isPending] = useActionState(
    updateStreamStatus,
    initialState,
  );
  const [isLive, setIsLive] = useState(initialIsLive);
  const [streamTitle, setStreamTitle] = useState(initialStreamTitle ?? "");
  const [gameName, setGameName] = useState(initialGameName ?? "iRacing");

  return (
    <form
      action={formAction}
      className="mt-6 rounded-xl border border-[#7B2FFF]/40 bg-black/70 p-5"
    >
      <input type="hidden" name="isLive" value={isLive ? "true" : "false"} />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#7B2FFF]/25 pb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-[#7B2FFF]">
            Control de Radar Manual
          </p>
          <h2 className="mt-0.5 text-base font-semibold text-white">
            Avisar estado de stream
          </h2>
        </div>

        <div className="inline-flex rounded-xl border border-[#7B2FFF]/35 bg-[#2A0F4F]/50 p-1">
          <button
            type="button"
            onClick={() => setIsLive(false)}
            aria-pressed={!isLive}
            className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition ${
              !isLive
                ? "bg-black text-white border border-[#7B2FFF]/50"
                : "text-white/65 hover:text-white"
            }`}
          >
            OFFLINE
          </button>
          <button
            type="button"
            onClick={() => setIsLive(true)}
            aria-pressed={isLive}
            className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition ${
              isLive
                ? "bg-[#7B2FFF] text-white shadow-sm"
                : "text-white/65 hover:text-white"
            }`}
          >
            EN VIVO
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="streamTitle"
            className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-white/80"
          >
            Título del stream{" "}
            <span className="font-sans text-[11px] normal-case text-white/50">
              (opcional)
            </span>
          </label>
          <input
            id="streamTitle"
            name="streamTitle"
            type="text"
            maxLength={100}
            value={streamTitle}
            onChange={(event) => setStreamTitle(event.target.value)}
            placeholder="Ej: Práctica GT3 en Spa"
            className="w-full rounded-xl border border-[#7B2FFF]/40 bg-black/90 px-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#7B2FFF] focus:outline-none focus:ring-2 focus:ring-[#7B2FFF]/40"
          />
          {state.fieldErrors?.streamTitle?.[0] && (
            <p className="mt-1.5 text-xs text-red-300">
              {state.fieldErrors.streamTitle[0]}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="gameName"
            className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-white/80"
          >
            Simulador{" "}
            <span className="font-sans text-[11px] normal-case text-white/50">
              (opcional)
            </span>
          </label>
          <input
            id="gameName"
            name="gameName"
            type="text"
            maxLength={50}
            value={gameName}
            onChange={(event) => setGameName(event.target.value)}
            placeholder="iRacing"
            className="w-full rounded-xl border border-[#7B2FFF]/40 bg-black/90 px-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#7B2FFF] focus:outline-none focus:ring-2 focus:ring-[#7B2FFF]/40"
          />
          {state.fieldErrors?.gameName?.[0] && (
            <p className="mt-1.5 text-xs text-red-300">
              {state.fieldErrors.gameName[0]}
            </p>
          )}
        </div>
      </div>

      {state.error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-500/50 bg-red-950/50 px-4 py-3 text-sm text-red-200"
        >
          {state.error}
        </div>
      )}

      {state.successMessage && !state.error && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-[#7B2FFF] bg-[#7B2FFF]/20 px-4 py-3 text-sm text-white"
        >
          {state.successMessage}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-4">
        <p className="font-mono text-[11px] text-white/55">
          Estado seleccionado:{" "}
          <span className={isLive ? "text-emerald-400" : "text-white/75"}>
            {isLive ? "EN VIVO" : "OFFLINE"}
          </span>
        </p>

        <button
          type="submit"
          disabled={isPending}
          className="rounded-xl bg-[#7B2FFF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#8E4DFF] focus:outline-none focus:ring-2 focus:ring-[#7B2FFF] focus:ring-offset-2 focus:ring-offset-black disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Actualizando..." : "Guardar estado"}
        </button>
      </div>
    </form>
  );
}
