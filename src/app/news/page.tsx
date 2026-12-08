import { connection } from "next/server";
import { Suspense } from "react";
import { getIracingNews } from "@/lib/iracing-news";

const newsDateFormatter = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

async function IracingNewsFeed() {
  await connection();

  const items = await getIracingNews();

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center shadow-glow">
        <p className="font-mono text-sm text-muted">
          No pudimos obtener las últimas novedades de iRacing en este momento.
        </p>
        <a
          href="https://www.iracing.com/news/"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-xs font-semibold text-on-accent transition hover:bg-accent/85"
        >
          Ver noticias directamente en iRacing ↗
        </a>
      </div>
    );
  }

  return (
    <ul className="space-y-4">
      {items.map((item) => (
        <li
          key={item.link}
          className="rounded-2xl border border-line bg-surface p-5 shadow-glow transition hover:border-accent sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-md border border-accent/50 bg-accent-soft px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase text-fg">
              iRacing Feed
            </span>

            {item.publishedAt && (
              <time
                dateTime={item.publishedAt}
                className="font-mono text-xs text-muted"
              >
                {newsDateFormatter.format(new Date(item.publishedAt))}
              </time>
            )}
          </div>

          <h2 className="mt-3 text-lg font-bold leading-snug text-fg">
            <a
              href={item.link}
              target="_blank"
              rel="noopener noreferrer"
              className="transition hover:text-accent"
            >
              {item.title}
            </a>
          </h2>

          {item.summary && (
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {item.summary}
            </p>
          )}

          <div className="mt-4 border-t border-line pt-3">
            <a
              href={item.link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-accent transition hover:underline"
            >
              Leer artículo en iRacing ↗
            </a>
          </div>
        </li>
      ))}
    </ul>
  );
}

function NewsSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="rounded-2xl border border-line bg-surface p-6">
        <div className="h-5 w-32 rounded bg-accent-soft" />
        <div className="mt-3 h-6 w-3/4 rounded bg-surface-2" />
        <div className="mt-2 h-12 w-full rounded bg-surface-2" />
      </div>
      <div className="rounded-2xl border border-line bg-surface p-6">
        <div className="h-5 w-32 rounded bg-accent-soft" />
        <div className="mt-3 h-6 w-2/3 rounded bg-surface-2" />
        <div className="mt-2 h-12 w-full rounded bg-surface-2" />
      </div>
    </div>
  );
}

export default function NewsPage() {
  return (
    <main className="flex flex-1 flex-col items-center px-4 py-8">
      <section className="w-full max-w-4xl space-y-6">
        <div className="rounded-2xl border border-line bg-surface p-6 shadow-glow sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
            <div>
              <p className="font-mono text-xs uppercase tracking-widest text-accent">
                Race Control // Official RSS
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-fg sm:text-3xl">
                Noticias de iRacing
              </h1>
            </div>

            <a
              href="https://www.iracing.com/news/"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-line bg-surface-2 px-3.5 py-2 font-mono text-xs font-semibold text-fg transition hover:border-accent"
            >
              iracing.com/news ↗
            </a>
          </div>

          <p className="mt-3 text-sm text-muted">
            Últimas notas, parches y novedades del servicio oficial de iRacing.
          </p>
        </div>

        <Suspense fallback={<NewsSkeleton />}>
          <IracingNewsFeed />
        </Suspense>
      </section>
    </main>
  );
}
