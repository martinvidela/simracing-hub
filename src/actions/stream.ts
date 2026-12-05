"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { streamStatusSchema } from "@/validators/stream";

export type StreamActionState = {
  error?: string;
  successMessage?: string;
  fieldErrors?: {
    isLive?: string[];
    streamTitle?: string[];
    gameName?: string[];
  };
};

function parseBooleanFormValue(raw: FormDataEntryValue | null): unknown {
  if (raw === "true" || raw === "on") {
    return true;
  }
  if (raw === "false" || raw === "off") {
    return false;
  }
  return raw;
}

export async function updateStreamStatus(
  _prevState: StreamActionState,
  formData: FormData,
): Promise<StreamActionState> {
  const rawInput = {
    isLive: parseBooleanFormValue(formData.get("isLive")),
    streamTitle: formData.get("streamTitle"),
    gameName: formData.get("gameName"),
  };

  const parsed = streamStatusSchema.safeParse(rawInput);

  if (!parsed.success) {
    const flattened = z.flattenError(parsed.error);
    return {
      error: "Revisá los datos del radar antes de guardar.",
      fieldErrors: {
        isLive: flattened.fieldErrors.isLive,
        streamTitle: flattened.fieldErrors.streamTitle,
        gameName: flattened.fieldErrors.gameName,
      },
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      error: "Necesitás iniciar sesión para actualizar tu radar en vivo.",
    };
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { id: true },
  });

  if (!profile) {
    return {
      error: "Completá tu perfil de piloto antes de actualizar tu estado en vivo.",
    };
  }

  const resolvedTitle = parsed.data.streamTitle ?? null;
  const resolvedGameName = parsed.data.gameName ?? "iRacing";

  try {
    await prisma.streamStatus.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        isLive: parsed.data.isLive,
        streamTitle: resolvedTitle,
        gameName: resolvedGameName,
        source: "MANUAL",
      },
      update: {
        isLive: parsed.data.isLive,
        streamTitle: resolvedTitle,
        gameName: resolvedGameName,
        source: "MANUAL",
      },
    });
  } catch (error) {
    console.error("Error updating stream status:", error);
    return {
      error: "No pudimos actualizar tu estado en vivo. Intentá de nuevo.",
    };
  }

  revalidatePath("/");

  return {
    successMessage: parsed.data.isLive
      ? "Radar activado: figurás EN VIVO en el paddock."
      : "Radar actualizado: pasaste a OFFLINE.",
  };
}
