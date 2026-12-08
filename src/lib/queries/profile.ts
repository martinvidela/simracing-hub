import { prisma } from "@/lib/prisma";

const profileSelect = {
  id: true,
  username: true,
  twitchUsername: true,
  iracingName: true,
  avatarUrl: true,
  bannerUrl: true,
  bio: true,
  role: true,
  createdAt: true,
  _count: {
    select: {
      posts: true,
      comments: true,
      wallComments: true,
    },
  },
  streamStatus: {
    select: {
      isLive: true,
      streamTitle: true,
      gameName: true,
      source: true,
    },
  },
} as const;

export async function getPublicProfileByUsername(rawUsername: string) {
  const cleanUsername = rawUsername.trim();
  if (!cleanUsername) {
    return null;
  }

  let profile = await prisma.profile.findUnique({
    where: { username: cleanUsername },
    select: profileSelect,
  });

  if (!profile) {
    profile = await prisma.profile.findFirst({
      where: {
        username: {
          equals: cleanUsername,
          mode: "insensitive",
        },
      },
      select: profileSelect,
    });
  }

  if (!profile) {
    return null;
  }

  const [recentPosts, recentComments, wallComments] = await Promise.all([
    prisma.post.findMany({
      where: { authorId: profile.id },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        id: true,
        title: true,
        category: true,
        score: true,
        createdAt: true,
        _count: {
          select: { comments: true },
        },
      },
    }),
    prisma.comment.findMany({
      where: { authorId: profile.id },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        id: true,
        content: true,
        createdAt: true,
        post: {
          select: {
            id: true,
            title: true,
            category: true,
          },
        },
      },
    }),
    prisma.profileComment.findMany({
      where: { profileId: profile.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        profileId: true,
        authorId: true,
        body: true,
        createdAt: true,
        author: {
          select: {
            username: true,
            iracingName: true,
            avatarUrl: true,
          },
        },
      },
    }),
  ]);

  return {
    profile,
    recentPosts,
    recentComments,
    wallComments,
  };
}

export type PublicProfileData = NonNullable<
  Awaited<ReturnType<typeof getPublicProfileByUsername>>
>;
export type ProfileWallCommentItem = PublicProfileData["wallComments"][number];
