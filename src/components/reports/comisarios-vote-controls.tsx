"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { resolveReportAsAdmin, voteReport } from "@/actions/report";
import type { ReportVoteChoiceValue } from "@/validators/report";

type ComisariosVoteControlsProps = {
  reportId: string;
  deleteVotes: number;
  keepVotes: number;
  totalVotes: number;
  currentUserChoice: ReportVoteChoiceValue | null;
  isAuthenticated: boolean;
  isPostAuthor: boolean;
  isAdmin: boolean;
};

export function ComisariosVoteControls({
  reportId,
  deleteVotes,
  keepVotes,
  totalVotes,
  currentUserChoice,
  isAuthenticated,
  isPostAuthor,
  isAdmin,
}: ComisariosVoteControlsProps) {
  const [isPending, startTransition] = useTransition();
  const [showAuthNotice, setShowAuthNotice] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const deletePct =
    totalVotes > 0 ? Math.round((deleteVotes / totalVotes) * 100) : 0;
  const keepPct =
    totalVotes > 0 ? Math.round((keepVotes / totalVotes) * 100) : 0;

  function handleVote(choice: ReportVoteChoiceValue) {
    setErrorMessage(null);
    setStatusNote(null);

    if (!isAuthenticated) {
      setShowAuthNotice(true);
      return;
    }

    setShowAuthNotice(false);

    startTransition(async () => {
      const result = await voteReport({ reportId, choice });

      if (result.requiresAuth) {
        setShowAuthNotice(true);
        return;
      }

      if (!result.ok) {
        setErrorMessage(
          result.error ?? "No se pudo registrar tu voto en Comisarios.",
        );
        return;
      }

      if (result.resolution === "DELETED") {
        setStatusNote("Caso cerrado: el post fue turbodeleteado.");
      } else if (result.resolution === "KEPT") {
        setStatusNote("Caso cerrado: Perdonado wachin de epoca.");
      }
    });
  }

  function handleAdminResolve(choice: ReportVoteChoiceValue) {
    setErrorMessage(null);
    setStatusNote(null);

    startTransition(async () => {
      const result = await resolveReportAsAdmin({ reportId, choice });

      if (!result.ok) {
        setErrorMessage(
          result.error ?? "No se pudo resolver el caso como administrador.",
        );
        return;
      }

      setStatusNote(
        result.resolution === "DELETED"
          ? "Resuelto por Admin: post turbodeleteado."
          : "Resuelto por Admin: Perdonado wachin de epoca.",
      );
    });
  }

  return (
    <div className="space-y-3 rounded-xl border border-line bg-bg p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex flex-wrap items-center gap-3 font-mono text-xs sm:gap-4">
          <span className="text-danger">
            Turbodeletear:{" "}
            <strong className="tabular-nums">{deleteVotes}</strong>{" "}
            <span className="tabular-nums text-muted">({deletePct}%)</span>
          </span>
          <span className="text-live">
            Perdonado wachin de epoca:{" "}
            <strong className="tabular-nums">{keepVotes}</strong>{" "}
            <span className="tabular-nums text-muted">({keepPct}%)</span>
          </span>
        </div>

        <span className="font-mono text-[11px] tabular-nums text-muted">
          Total: {totalVotes} {totalVotes === 1 ? "voto" : "votos"} (mín. 5)
        </span>
      </div>

      <div
        aria-hidden="true"
        className="flex h-2 w-full overflow-hidden rounded-full bg-surface-2"
      >
        {totalVotes > 0 && (
          <>
            <div
              style={{ width: `${deletePct}%` }}
              className="bg-danger transition-all duration-300"
            />
            <div
              style={{ width: `${keepPct}%` }}
              className="bg-live transition-all duration-300"
            />
          </>
        )}
      </div>

      {isPostAuthor ? (
        <p className="font-mono text-xs text-muted">
          Sos el autor de esta publicación: no podés votar en tu propio caso.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => handleVote("DELETE")}
            disabled={isPending}
            aria-pressed={currentUserChoice === "DELETE"}
            className={`inline-flex min-h-[40px] cursor-pointer items-center rounded-xl border px-3 py-1.5 font-mono text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0 sm:px-4 sm:py-2 ${
              currentUserChoice === "DELETE"
                ? "border-danger bg-danger/20 text-danger"
                : "border-line bg-surface-2 text-fg hover:border-danger/60 hover:text-danger"
            }`}
          >
            Turbodeletear (<span className="tabular-nums">{deleteVotes}</span>)
          </button>

          <button
            type="button"
            onClick={() => handleVote("KEEP")}
            disabled={isPending}
            aria-pressed={currentUserChoice === "KEEP"}
            className={`inline-flex min-h-[40px] cursor-pointer items-center rounded-xl border px-3 py-1.5 font-mono text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0 sm:px-4 sm:py-2 ${
              currentUserChoice === "KEEP"
                ? "border-live bg-live/15 text-live"
                : "border-line bg-surface-2 text-fg hover:border-live/60 hover:text-live"
            }`}
          >
            Perdonado wachin de epoca (
            <span className="tabular-nums">{keepVotes}</span>)
          </button>
        </div>
      )}

      {isAdmin && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <span className="font-mono text-[11px] uppercase tracking-wider text-accent">
            Admin directo:
          </span>
          <button
            type="button"
            onClick={() => handleAdminResolve("DELETE")}
            disabled={isPending}
            className="inline-flex min-h-[40px] cursor-pointer items-center rounded-lg border border-danger/50 bg-danger/10 px-3 py-1.5 font-mono text-[11px] font-semibold text-danger transition hover:bg-danger/20 disabled:opacity-60 sm:min-h-0 sm:py-1"
          >
            Resolver: Turbodeletear
          </button>
          <button
            type="button"
            onClick={() => handleAdminResolve("KEEP")}
            disabled={isPending}
            className="inline-flex min-h-[40px] cursor-pointer items-center rounded-lg border border-live/50 bg-live/10 px-3 py-1.5 font-mono text-[11px] font-semibold text-live transition hover:bg-live/20 disabled:opacity-60 sm:min-h-0 sm:py-1"
          >
            Resolver: Perdonado wachin de epoca
          </button>
        </div>
      )}

      {showAuthNotice && (
        <div
          role="alert"
          className="rounded-lg border border-accent/50 bg-accent-soft px-3 py-2 font-mono text-xs text-fg"
        >
          Necesitás iniciar sesión para votar en Comisarios.{" "}
          <Link
            href="/login"
            className="font-semibold text-accent underline underline-offset-2 hover:text-fg"
          >
            Iniciar sesión
          </Link>
        </div>
      )}

      {errorMessage && (
        <p role="alert" className="font-mono text-xs text-danger">
          {errorMessage}
        </p>
      )}

      {statusNote && (
        <p role="status" className="font-mono text-xs text-live">
          {statusNote}
        </p>
      )}
    </div>
  );
}
