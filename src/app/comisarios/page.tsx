import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ComisariosVoteControls } from "@/components/reports/comisarios-vote-controls";
import { prisma } from "@/lib/prisma";
import { getOpenReports } from "@/lib/queries/reports";
import { createClient } from "@/lib/supabase/server";
import { isSafeHttpUrl, POST_CATEGORY_LABELS } from "@/validators/post";

const reportDateFormatter = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

async function ComisariosGate() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [reports, profile] = await Promise.all([
    getOpenReports(user?.id),
    user
      ? prisma.profile.findUnique({
          where: { id: user.id },
          select: { id: true, role: true },
        })
      : Promise.resolve(null),
  ]);

  const isAuthenticated = Boolean(user);
  const isAdmin = profile?.role === "ADMIN";

  return (
    <section className="w-full max-w-4xl min-w-0 space-y-4 sm:space-y-6">
      <div className="rounded-xl border border-line bg-surface p-4 shadow-glow sm:rounded-2xl sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3.5 sm:gap-4 sm:pb-4">
          <div className="min-w-0">
            <p className="font-mono text-xs uppercase tracking-widest text-accent">
              Stewards // Moderación Comunitaria
            </p>
            <h1 className="mt-1 text-lg font-bold tracking-tight text-fg sm:text-2xl">
              Comisarios
            </h1>
          </div>

          <span className="shrink-0 whitespace-nowrap rounded-full border border-line bg-surface-2 px-3 py-1 font-mono text-xs font-semibold tabular-nums text-fg sm:px-3.5">
            {reports.length} {reports.length === 1 ? "caso abierto" : "casos abiertos"}
          </span>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-muted sm:mt-4">
          Revisá los posts enviados por la comunidad y votá{" "}
          <strong className="text-danger">Turbodeletear</strong> o{" "}
          <strong className="text-live">Perdonado wachin de epoca</strong>. Con un
          mínimo de 5 votos: más del 65% a Turbodeletear elimina el post; 50% o
          más a Perdonado wachin de epoca lo absuelve.
        </p>

        {isAuthenticated && !profile && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/50 bg-accent-soft px-3.5 py-3 sm:px-4">
            <p className="text-xs text-fg">
              Completá tu perfil de piloto para poder votar en Comisarios.
            </p>
            <Link
              href="/onboarding"
              className="inline-flex min-h-[40px] items-center rounded-lg bg-accent px-3 py-1.5 font-mono text-xs font-semibold text-on-accent sm:min-h-0"
            >
              Completar perfil
            </Link>
          </div>
        )}
      </div>

      {reports.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface p-6 text-center sm:rounded-2xl sm:p-8">
          <p className="font-mono text-sm text-muted">
            No hay casos abiertos en Comisarios. Pista limpia.
          </p>
        </div>
      ) : (
        <ul className="space-y-3.5 sm:space-y-4">
          {reports.map((report) => {
            const safeMedia = isSafeHttpUrl(report.post.mediaUrl)
              ? report.post.mediaUrl
              : null;

            return (
              <li
                key={report.id}
                className="min-w-0 space-y-3.5 rounded-xl border border-line bg-surface p-4 shadow-glow sm:space-y-4 sm:rounded-2xl sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-line pb-3 sm:gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-[11px] uppercase tracking-wider text-danger">
                      Denunciado por @{report.reporterUsername}
                    </p>
                    <p className="mt-1 break-words [overflow-wrap:anywhere] text-sm font-medium text-fg">
                      Motivo: {report.reason}
                    </p>
                  </div>

                  <time
                    dateTime={report.createdAt.toISOString()}
                    className="shrink-0 font-mono text-[11px] text-muted"
                  >
                    {reportDateFormatter.format(report.createdAt)}
                  </time>
                </div>

                <div className="min-w-0 rounded-xl border border-line bg-surface-2 p-3.5 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="shrink-0 rounded-md border border-accent/50 bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-fg">
                        {POST_CATEGORY_LABELS[report.post.category]}
                      </span>
                      <span className="min-w-0 truncate font-mono text-xs text-muted">
                        @{report.post.authorUsername}
                        {report.post.authorIracingName
                          ? ` · ${report.post.authorIracingName}`
                          : ""}
                      </span>
                    </div>

                    <Link
                      href={`/post/${report.post.id}`}
                      className="inline-flex min-h-[36px] shrink-0 items-center font-mono text-xs font-semibold text-accent transition hover:underline sm:min-h-0"
                    >
                      Ver post →
                    </Link>
                  </div>

                  <h2 className="mt-2 min-w-0 break-words [overflow-wrap:anywhere] text-base font-semibold text-fg">
                    <Link
                      href={`/post/${report.post.id}`}
                      className="transition hover:text-accent"
                    >
                      {report.post.title}
                    </Link>
                  </h2>

                  {report.post.content && (
                    <p className="mt-1.5 line-clamp-3 min-w-0 whitespace-pre-line break-words [overflow-wrap:anywhere] text-sm text-muted">
                      {report.post.content}
                    </p>
                  )}

                  {safeMedia && (
                    <a
                      href={safeMedia}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex min-h-[36px] items-center gap-1 font-mono text-xs text-accent hover:underline sm:min-h-0"
                    >
                      Enlace adjunto ↗
                    </a>
                  )}
                </div>

                <ComisariosVoteControls
                  reportId={report.id}
                  deleteVotes={report.deleteVotes}
                  keepVotes={report.keepVotes}
                  totalVotes={report.totalVotes}
                  currentUserChoice={report.currentUserChoice}
                  isAuthenticated={isAuthenticated}
                  isPostAuthor={report.isPostAuthor}
                  isAdmin={isAdmin}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function ComisariosSkeleton() {
  return (
    <div className="w-full max-w-4xl space-y-6 animate-pulse">
      <div className="rounded-2xl border border-line bg-surface p-8">
        <div className="h-7 w-48 rounded bg-accent-soft" />
        <div className="mt-4 h-4 w-3/4 rounded bg-surface-2" />
      </div>
      <div className="rounded-2xl border border-line bg-surface p-6">
        <div className="h-5 w-56 rounded bg-surface-2" />
        <div className="mt-4 h-24 w-full rounded-xl bg-surface-2" />
      </div>
    </div>
  );
}

export default function ComisariosPage() {
  return (
    <main className="flex flex-1 flex-col items-center px-3.5 py-3.5 sm:px-6 sm:py-8">
      <Suspense fallback={<ComisariosSkeleton />}>
        <ComisariosGate />
      </Suspense>
    </main>
  );
}
