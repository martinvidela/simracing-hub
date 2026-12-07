import type { PostCategory } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type {
  PostCommentItem,
  RootPostCommentItem,
  VoteValue,
} from "@/types/post";

export type { PostCommentItem, RootPostCommentItem, VoteValue };

function toVoteValue(value: number | undefined | null): VoteValue {
  return value === 1 || value === -1 ? value : null;
}

export async function getFeedPosts(
  category?: PostCategory,
  currentUserId?: string,
) {
  const posts = await prisma.post.findMany({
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
      mediaThumbnailUrl: true,
      score: true,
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

  if (!currentUserId || posts.length === 0) {
    return posts.map((post) => ({
      ...post,
      currentUserVote: null as VoteValue,
    }));
  }

  const votes = await prisma.vote.findMany({
    where: {
      userId: currentUserId,
      postId: {
        in: posts.map((post) => post.id),
      },
    },
    select: {
      postId: true,
      value: true,
    },
  });

  const voteByPostId = new Map<string, VoteValue>();
  for (const vote of votes) {
    voteByPostId.set(vote.postId, toVoteValue(vote.value));
  }

  return posts.map((post) => ({
    ...post,
    currentUserVote: voteByPostId.get(post.id) ?? null,
  }));
}

export async function getPostDetail(id: string, currentUserId?: string) {
  const [post, userVote] = await Promise.all([
    prisma.post.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        content: true,
        category: true,
        mediaUrl: true,
        mediaThumbnailUrl: true,
        score: true,
        createdAt: true,
        author: {
          select: {
            username: true,
            iracingName: true,
            avatarUrl: true,
          },
        },
        comments: {
          orderBy: {
            createdAt: "asc",
          },
          select: {
            id: true,
            parentId: true,
            content: true,
            createdAt: true,
            author: {
              select: {
                username: true,
                iracingName: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
    }),
    currentUserId
      ? prisma.vote.findUnique({
          where: {
            userId_postId: {
              userId: currentUserId,
              postId: id,
            },
          },
          select: {
            value: true,
          },
        })
      : Promise.resolve(null),
  ]);

  if (!post) {
    return null;
  }

  const rootComments: RootPostCommentItem[] = [];
  const rootById = new Map<string, RootPostCommentItem>();

  for (const comment of post.comments) {
    if (comment.parentId === null) {
      const rootNode: RootPostCommentItem = {
        ...comment,
        replies: [],
      };
      rootComments.push(rootNode);
      rootById.set(comment.id, rootNode);
    } else {
      const parentNode = rootById.get(comment.parentId);
      if (parentNode) {
        parentNode.replies.push(comment);
      }
    }
  }

  return {
    id: post.id,
    title: post.title,
    content: post.content,
    category: post.category,
    mediaUrl: post.mediaUrl,
    mediaThumbnailUrl: post.mediaThumbnailUrl,
    score: post.score,
    createdAt: post.createdAt,
    author: post.author,
    currentUserVote: toVoteValue(userVote?.value),
    totalComments: post.comments.length,
    comments: rootComments,
  };
}

export type FeedPostItem = Awaited<ReturnType<typeof getFeedPosts>>[number];
export type PostDetailItem = NonNullable<
  Awaited<ReturnType<typeof getPostDetail>>
>;
