"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { signOutAction } from "@/actions/auth";

const PRIMARY_NAV_ITEMS = [
  { href: "/twitch", label: "Twitch" },
  { href: "/comisarios", label: "Comisarios" },
  { href: "/news", label: "News" },
  { href: "/play", label: "Jugar" },
] as const;

function isRouteActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function MobileSignOutButton({
  onPendingChange,
}: {
  onPendingChange: (pending: boolean) => void;
}) {
  const { pending } = useFormStatus();

  useEffect(() => {
    onPendingChange(pending);
  }, [onPendingChange, pending]);

  return (
    <button
      type="submit"
      disabled={pending}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      className="flex min-h-[44px] w-full cursor-pointer items-center py-2.5 text-left font-mono text-xs font-semibold uppercase tracking-wider text-muted transition-[transform,opacity,color] duration-150 hover:text-danger active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? "Saliendo..." : "Salir"}
    </button>
  );
}

export function DesktopNavLinks() {
  const pathname = usePathname();

  return (
    <div className="hidden items-center gap-1 md:flex">
      {PRIMARY_NAV_ITEMS.map((item) => {
        const active = isRouteActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex items-center rounded-lg px-2.5 py-1.5 font-mono text-xs font-semibold uppercase tracking-wider transition-[transform,opacity,color,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              active
                ? "bg-accent-soft text-fg"
                : "text-muted hover:bg-surface-2/60 hover:text-fg"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}

export function MobileNavMenu({
  isAuthenticated = false,
}: {
  isAuthenticated?: boolean;
}) {
  const pathname = usePathname();
  const menuId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isSigningOutRef = useRef(false);

  const handleSignOutPendingChange = useCallback((pending: boolean) => {
    isSigningOutRef.current = pending;
  }, []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSigningOutRef.current) {
        setIsOpen(false);
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (isSigningOutRef.current) {
        return;
      }

      const target = event.target;
      if (
        containerRef.current &&
        target instanceof Node &&
        !containerRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="md:hidden">
      <button
        type="button"
        onClick={() => {
          if (!isSigningOutRef.current) {
            setIsOpen((prev) => !prev);
          }
        }}
        aria-expanded={isOpen}
        aria-controls={menuId}
        aria-label={isOpen ? "Cerrar menú" : "Abrir menú"}
        className={`inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg transition-[transform,opacity,color,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          isOpen
            ? "bg-accent-soft text-fg"
            : "text-fg hover:bg-surface-2/60"
        }`}
      >
        {isOpen ? (
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        ) : (
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        )}
      </button>

      {isOpen && (
        <div
          id={menuId}
          className="animate-enter absolute inset-x-0 top-full z-40 max-h-[calc(100dvh-3.25rem)] overflow-y-auto border-b border-line bg-surface px-3.5 pt-1 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-glow"
        >
          <ul className="divide-y divide-line">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const active = isRouteActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setIsOpen(false)}
                    className={`flex min-h-[44px] w-full items-center justify-between py-2.5 font-mono text-xs font-semibold uppercase tracking-wider transition-[transform,opacity,color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      active ? "text-accent" : "text-muted hover:text-fg"
                    }`}
                  >
                    <span>{item.label}</span>
                    {active && (
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full bg-accent"
                      />
                    )}
                  </Link>
                </li>
              );
            })}

            {isAuthenticated && (
              <li>
                <form
                  action={signOutAction}
                  onClick={(event) => event.stopPropagation()}
                  onPointerDown={(event) => event.stopPropagation()}
                >
                  <MobileSignOutButton
                    onPendingChange={handleSignOutPendingChange}
                  />
                </form>
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
