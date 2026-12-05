import { prisma } from "@/lib/prisma";

export async function getLiveStreams() {
  return prisma.streamStatus.findMany({
    where: {
      isLive: true,
    },
    orderBy: {
      updatedAt: "desc",
    },
    select: {
      id: true,
      streamTitle: true,
      gameName: true,
      source: true,
      updatedAt: true,
      user: {
        select: {
          username: true,
          twitchUsername: true,
          iracingName: true,
          avatarUrl: true,
        },
      },
    },
  });
}

export type LiveStreamItem = Awaited<ReturnType<typeof getLiveStreams>>[number];
