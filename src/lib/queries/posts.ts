import type { PostCategory } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export async function getFeedPosts(category?: PostCategory) {
  return prisma.post.findMany({
    where: category ? { category } : undefined,
    orderBy: {
      createdAt: "desc",
    },
    select: {
      id: true,
      title: true,
      content: true,
      category: true,
      mediaUrl: true,
      createdAt: true,
      author: {
        select: {
          username: true,
          iracingName: true,
          avatarUrl: true,
        },
      },
      _count: {
        select: {
          comments: true,
        },
      },
    },
  });
}

export type FeedPostItem = Awaited<ReturnType<typeof getFeedPosts>>[number];
