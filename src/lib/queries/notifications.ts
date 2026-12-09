import type { NotificationType } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type {
  NotificationItem,
  NotificationTypeValue,
} from "@/types/notification";

function toNotificationTypeValue(
  value: NotificationType,
): NotificationTypeValue {
  return value === "WALL_MESSAGE" ? "WALL_MESSAGE" : "POST_COMMENT";
}

export async function getUserNotifications(userId: string): Promise<{
  unreadCount: number;
  items: NotificationItem[];
}> {
  const [unreadCount, rows] = await Promise.all([
    prisma.notification.count({
      where: {
        recipientId: userId,
        readAt: null,
      },
    }),
    prisma.notification.findMany({
      where: {
        recipientId: userId,
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 20,
      select: {
        id: true,
        type: true,
        readAt: true,
        createdAt: true,
        actor: {
          select: {
            username: true,
            avatarUrl: true,
          },
        },
        post: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    }),
  ]);

  return {
    unreadCount,
    items: rows.map((row) => ({
      id: row.id,
      type: toNotificationTypeValue(row.type),
      readAt: row.readAt,
      createdAt: row.createdAt,
      actor: row.actor,
      post: row.post,
    })),
  };
}
