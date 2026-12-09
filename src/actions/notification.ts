"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { notificationIdSchema } from "@/validators/notification";

export type NotificationActionResult = {
  ok: boolean;
  error?: string;
};

export async function markNotificationRead(
  notificationId: string,
): Promise<NotificationActionResult> {
  const parsedId = notificationIdSchema.safeParse(notificationId);
  if (!parsedId.success) {
    return {
      ok: false,
      error: "Identificador de notificación inválido.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      error: "Necesitás iniciar sesión para actualizar notificaciones.",
    };
  }

  try {
    await prisma.notification.updateMany({
      where: {
        id: parsedId.data,
        recipientId: user.id,
        readAt: null,
      },
      data: {
        readAt: new Date(),
      },
    });
  } catch (error) {
    console.error("Error marking notification read:", error);
    return {
      ok: false,
      error: "No pudimos marcar la notificación como leída.",
    };
  }

  revalidatePath("/", "layout");

  return { ok: true };
}

export async function markAllNotificationsRead(): Promise<NotificationActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      error: "Necesitás iniciar sesión para actualizar notificaciones.",
    };
  }

  try {
    await prisma.notification.updateMany({
      where: {
        recipientId: user.id,
        readAt: null,
      },
      data: {
        readAt: new Date(),
      },
    });
  } catch (error) {
    console.error("Error marking all notifications read:", error);
    return {
      ok: false,
      error: "No pudimos marcar las notificaciones como leídas.",
    };
  }

  revalidatePath("/", "layout");

  return { ok: true };
}
