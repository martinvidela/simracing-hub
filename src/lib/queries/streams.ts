import { prisma } from "@/lib/prisma";

export async function getLiveStreams() {
  return prisma.streamStatus.findMany({
    where: {
      isLive: true,
      source: "TWITCH_WEBHOOK",
      user: {
        twitchUsername: { not: null },
      },
    },
    orderBy: {
      updatedAt: "desc",
    },
    select: {
      id: true,
      streamTitle: true,
      gameName: true,
      updatedAt: true,
      user: {
        select: {
          username: true,
          twitchUsername: true,
          avatarUrl: true,
        },
      },
    },
  });
}

export async function getTwitchDirectory() {
  const profiles = await prisma.profile.findMany({
    where: {
      twitchUsername: { not: null },
    },
    orderBy: {
      username: "asc",
    },
    select: {
      id: true,
      username: true,
      twitchUsername: true,
      iracingName: true,
      avatarUrl: true,
      streamStatus: {
        select: {
          isLive: true,
          streamTitle: true,
          gameName: true,
          source: true,
          updatedAt: true,
        },
      },
    },
  });

  const liveChannels = profiles
    .filter(
      (profile) =>
        profile.streamStatus?.isLive === true &&
        profile.streamStatus.source === "TWITCH_WEBHOOK",
    )
    .sort((a, b) => {
      const aTime = a.streamStatus?.updatedAt.getTime() ?? 0;
      const bTime = b.streamStatus?.updatedAt.getTime() ?? 0;
      return bTime - aTime;
    });

  const liveIds = new Set(liveChannels.map((profile) => profile.id));
  const restChannels = profiles.filter((profile) => !liveIds.has(profile.id));

  return {
    liveChannels,
    restChannels,
  };
}

export type LiveStreamItem = Awaited<ReturnType<typeof getLiveStreams>>[number];
