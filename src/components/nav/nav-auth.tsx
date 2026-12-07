import Link from "next/link";
import { connection } from "next/server";
import { signOutAction } from "@/actions/auth";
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
      <Link
        href="/login"
        className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-on-accent transition hover:bg-accent/85 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        Iniciar sesión
      </Link>
    );
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { username: true },
  });

  if (!profile) {
    return (
      <Link
        href="/onboarding"
        className="rounded-lg border border-accent px-3.5 py-1.5 text-xs font-semibold text-fg transition hover:bg-accent-soft"
      >
        Completar perfil
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Link
        href="/twitch"
        className="hidden rounded-lg border border-line bg-surface-2 px-3 py-1.5 font-mono text-xs text-fg transition hover:border-accent sm:inline-flex"
        title="Tu perfil y estado de stream"
      >
        @{profile.username}
      </Link>
      <form action={signOutAction}>
        <button
          type="submit"
          className="rounded-lg border border-line bg-surface-2 px-3 py-1.5 font-mono text-xs text-muted transition hover:border-accent hover:text-fg"
        >
          Salir
        </button>
      </form>
    </div>
  );
}
