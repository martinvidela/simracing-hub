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
      className="mt-6 rounded-xl border border-line bg-surface-2 p-5"
    >
      <input type="hidden" name="isLive" value={isLive ? "true" : "false"} />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-accent">
            Control de Radar Manual
          </p>
          <h2 className="mt-0.5 text-base font-semibold text-fg">
            Avisar estado de stream
          </h2>
        </div>

        <div className="inline-flex rounded-xl border border-line bg-surface-2 p-1">
          <button
            type="button"
            onClick={() => setIsLive(false)}
            aria-pressed={!isLive}
            className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition ${
              !isLive
                ? "bg-bg text-fg border border-accent/50"
                : "text-muted hover:text-fg"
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
                ? "bg-accent text-on-accent shadow-sm"
                : "text-muted hover:text-fg"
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
            className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-fg"
          >
            Título del stream{" "}
            <span className="font-sans text-[11px] normal-case text-muted">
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
            className="w-full rounded-xl border border-line bg-bg px-4 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
          {state.fieldErrors?.streamTitle?.[0] && (
            <p className="mt-1.5 text-xs text-danger">
              {state.fieldErrors.streamTitle[0]}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="gameName"
            className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-fg"
          >
            Simulador{" "}
            <span className="font-sans text-[11px] normal-case text-muted">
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
            className="w-full rounded-xl border border-line bg-bg px-4 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
          {state.fieldErrors?.gameName?.[0] && (
            <p className="mt-1.5 text-xs text-danger">
              {state.fieldErrors.gameName[0]}
            </p>
          )}
        </div>
      </div>

      {state.error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-danger/50 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          {state.error}
        </div>
      )}

      {state.successMessage && !state.error && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-accent bg-accent-soft px-4 py-3 text-sm text-fg"
        >
          {state.successMessage}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-4">
        <p className="font-mono text-[11px] text-muted">
          Estado seleccionado:{" "}
          <span className={isLive ? "text-live" : "text-muted"}>
            {isLive ? "EN VIVO" : "OFFLINE"}
          </span>
        </p>

        <button
          type="submit"
          disabled={isPending}
          className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent transition hover:bg-accent/85 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Actualizando..." : "Guardar estado"}
        </button>
      </div>
    </form>
  );
}
