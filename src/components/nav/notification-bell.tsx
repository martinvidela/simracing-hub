"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/actions/notification";
import { formatCompactDate } from "@/lib/date";
import type { NotificationItem } from "@/types/notification";
import { isSafeHttpUrl } from "@/validators/post";

type NotificationBellProps = {
  initialNotifications: NotificationItem[];
  initialUnreadCount: number;
  currentUsername: string;
  serverNowMs: number;
};

export function NotificationBell({
  initialNotifications,
  initialUnreadCount,
  currentUsername,
  serverNowMs,
}: NotificationBellProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const [prevInitial, setPrevInitial] = useState({
    notifications: initialNotifications,
    unreadCount: initialUnreadCount,
  });
  const [items, setItems] = useState<NotificationItem[]>(initialNotifications);
  const [unreadCount, setUnreadCount] = useState<number>(initialUnreadCount);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (
    prevInitial.notifications !== initialNotifications ||
    prevInitial.unreadCount !== initialUnreadCount
  ) {
    setPrevInitial({
      notifications: initialNotifications,
      unreadCount: initialUnreadCount,
    });
    setItems(initialNotifications);
    setUnreadCount(initialUnreadCount);
  }

  function openModal() {
    setActionError(null);
    dialogRef.current?.showModal();
  }

  function closeModal() {
    dialogRef.current?.close();
  }

  async function handleMarkAllRead() {
    if (isMarkingAll || unreadCount === 0) {
      return;
    }

    const previousItems = items;
    const previousUnreadCount = unreadCount;
    const readTimestamp = new Date(serverNowMs);

    setActionError(null);
    setIsMarkingAll(true);
    setUnreadCount(0);
    setItems((prev) =>
      prev.map((item) =>
        item.readAt === null ? { ...item, readAt: readTimestamp } : item,
      ),
    );

    const result = await markAllNotificationsRead();
    setIsMarkingAll(false);

    if (!result.ok) {
      setItems(previousItems);
      setUnreadCount(previousUnreadCount);
      setActionError(
        result.error ?? "No pudimos marcar todas las notificaciones.",
      );
    }
  }

  async function handleItemClick(item: NotificationItem) {
    const targetUrl =
      item.type === "POST_COMMENT"
        ? item.post
          ? `/post/${item.post.id}`
          : "/"
        : `/u/${encodeURIComponent(currentUsername)}#muro`;

    if (item.readAt === null) {
      const readTimestamp = new Date(serverNowMs);
      setItems((prev) =>
        prev.map((entry) =>
          entry.id === item.id ? { ...entry, readAt: readTimestamp } : entry,
        ),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      closeModal();
      await markNotificationRead(item.id);
    } else {
      closeModal();
    }

    router.push(targetUrl);
  }

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        aria-label="Notificaciones"
        title="Notificaciones"
        className="relative inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition-[transform,opacity,color,background-color] duration-150 hover:bg-surface-2/60 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <svg
          viewBox="0 0 24 24"
          width="19"
          height="19"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>

        {unreadCount > 0 && (
          <span className="pointer-events-none absolute top-1.5 right-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 font-mono text-[10px] leading-none font-bold tabular-nums text-on-accent">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          closeModal();
        }}
        onClick={(event) => {
          if (event.target === dialogRef.current) {
            closeModal();
          }
        }}
        className="m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-md overflow-hidden rounded-xl border border-line bg-surface p-0 text-fg shadow-glow backdrop:bg-black/60"
      >
        <div className="flex max-h-[90dvh] flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
            <h2
              id={titleId}
              className="text-base font-bold tracking-tight text-fg"
            >
              Notificaciones
            </h2>

            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  disabled={isMarkingAll}
                  className="inline-flex min-h-[40px] cursor-pointer items-center rounded-lg px-2.5 text-xs font-medium text-muted transition-[transform,color,background-color] duration-150 hover:bg-surface-2 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0"
                >
                  {isMarkingAll ? "Marcando..." : "Marcar todo leído"}
                </button>
              )}

              <button
                type="button"
                onClick={closeModal}
                aria-label="Cerrar notificaciones"
                title="Cerrar"
                className="-mr-2 inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-lg text-muted transition-[transform,color,background-color] duration-150 hover:bg-surface-2 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                ×
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-5 sm:pb-4">
            {actionError && (
              <p role="alert" className="pt-3 text-xs text-danger">
                {actionError}
              </p>
            )}

            {items.length === 0 ? (
              <p className="py-6 text-sm text-muted">
                Todavía no tenés notificaciones.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {items.map((item) => {
                  const safeAvatarUrl = isSafeHttpUrl(item.actor.avatarUrl)
                    ? item.actor.avatarUrl
                    : null;
                  const initials = item.actor.username.slice(0, 2).toUpperCase();
                  const createdDate = new Date(item.createdAt);

                  return (
                    <li key={item.id} className="min-w-0">
                      <button
                        type="button"
                        onClick={() => void handleItemClick(item)}
                        className="flex min-h-[44px] w-full cursor-pointer items-start gap-3 py-3 text-left transition-[background-color,opacity] duration-150 hover:bg-surface-2/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        {safeAvatarUrl ? (
                          <Image
                            src={safeAvatarUrl}
                            alt={item.actor.username}
                            width={32}
                            height={32}
                            unoptimized
                            className="h-8 w-8 shrink-0 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2 font-mono text-[11px] font-bold text-fg">
                            {initials}
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <p className="min-w-0 break-words [overflow-wrap:anywhere] text-sm leading-snug text-muted">
                            <span className="font-semibold text-fg">
                              @{item.actor.username}
                            </span>{" "}
                            {item.type === "POST_COMMENT" ? (
                              <>
                                comentó en{" "}
                                <span className="font-medium text-fg">
                                  &ldquo;{item.post?.title ?? "tu publicación"}&rdquo;
                                </span>
                              </>
                            ) : (
                              "firmó tu muro"
                            )}
                          </p>

                          <time
                            dateTime={createdDate.toISOString()}
                            className="mt-1 block font-mono text-[11px] tabular-nums text-muted"
                          >
                            {formatCompactDate(createdDate, serverNowMs)}
                          </time>
                        </div>

                        {item.readAt === null && (
                          <span
                            aria-label="Sin leer"
                            className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent"
                          />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
