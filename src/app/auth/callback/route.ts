import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { sanitizeNextPath } from "@/lib/auth-redirect";
import { createClient } from "@/lib/supabase/server";
import {
  syncProfileFromTwitchAuth,
  syncTwitchChannelLiveState,
} from "@/lib/twitch-sync";

const callbackParamsSchema = z.object({
  code: z.string().min(1).max(4096),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams, origin } = request.nextUrl;
  const next = sanitizeNextPath(searchParams.get("next"));

  const loginError = () =>
    NextResponse.redirect(new URL("/login?error=oauth", origin));

  const parsed = callbackParamsSchema.safeParse({
    code: searchParams.get("code") ?? undefined,
  });

  if (!parsed.success) {
    return loginError();
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(
    parsed.data.code,
  );

  if (error || !data.user) {
    return loginError();
  }

  let destination = next;

  try {
    const result = await syncProfileFromTwitchAuth(data.user);

    if (result.outcome === "onboarding") {
      destination = "/onboarding";
    } else if (result.twitchUserId || result.twitchUsername) {
      // Fail-soft: el alta/sincronización con Twitch nunca debe bloquear el login.
      try {
        await syncTwitchChannelLiveState({
          userId: data.user.id,
          twitchUsername: result.twitchUsername,
          twitchUserId: result.twitchUserId,
        });
      } catch (twitchError) {
        console.error("Error sincronizando estado automático de Twitch:", twitchError);
      }
    }
  } catch (syncError) {
    // La sesión ya es válida: si falla el perfil, el Home/onboarding lo resuelven.
    console.error("Error sincronizando perfil desde Twitch:", syncError);
  }

  return NextResponse.redirect(new URL(destination, origin));
}
