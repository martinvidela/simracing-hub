import Link from "next/link";
import { connection } from "next/server";
import { signOutAction } from "@/actions/auth";
import { MobileNavMenu } from "@/components/nav/primary-nav";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

export async function NavAuth() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <div className="flex shrink-0 items-center gap-1">
        <Link
          href="/login"
          className="inline-flex h-10 items-center whitespace-nowrap rounded-lg bg-accent px-3 text-xs font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:h-9 sm:px-3.5"
        >
          <span className="sm:hidden">Entrar</span>
          <span className="hidden sm:inline">Iniciar sesión</span>
        </Link>
        <MobileNavMenu key="guest" isAuthenticated={false} />
      </div>
    );
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { username: true },
  });

  if (!profile) {
    return (
      <div className="flex shrink-0 items-center gap-1">
        <Link
          href="/onboarding"
          className="inline-flex min-h-[40px] items-center whitespace-nowrap px-2 text-xs font-semibold text-accent transition-[opacity] duration-150 hover:opacity-85 sm:min-h-0"
        >
          Perfil
        </Link>
        <MobileNavMenu key="auth-onboarding" isAuthenticated />
      </div>
    );
  }

  return (
    <div className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-2">
      <Link
        href={`/u/${profile.username}`}
        className="inline-flex min-h-[40px] max-w-[116px] min-w-0 items-center truncate px-1.5 text-xs font-medium text-fg transition-[transform,opacity,color] duration-150 hover:text-accent active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:max-w-none"
        title="Ver mi perfil público"
      >
        <span className="truncate">@{profile.username}</span>
      </Link>

      <form action={signOutAction} className="hidden md:block">
        <button
          type="submit"
          className="inline-flex h-9 cursor-pointer items-center px-2 text-xs font-medium text-muted transition-[transform,opacity,color] duration-150 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Salir
        </button>
      </form>

      <MobileNavMenu key="auth" isAuthenticated />
    </div>
  );
}
