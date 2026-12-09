import type { PostCategory } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type {
  PollOptionItem,
  PostCommentItem,
  PostPoll,
  RootPostCommentItem,
  VoteValue,
} from "@/types/post";

export type {
  PollOptionItem,
  PostCommentItem,
  PostPoll,
  RootPostCommentItem,
  VoteValue,
};

function toVoteValue(value: number | undefined | null): VoteValue {
  return value === 1 || value === -1 ? value : null;
}

type RawPollOption = {
  id: string;
  postId: string;
  label: string;
  position: number;
};

type GroupedOptionCount = {
  optionId: string;
  _count: {
    _all: number;
  };
};

type RawUserPollVote = {
  postId: string;
  optionId: string;
};

function buildPollByPostId(
  options: RawPollOption[],
  groupedCounts: GroupedOptionCount[],
  userPollVotes: RawUserPollVote[],
): Map<string, PostPoll> {
  const countByOptionId = new Map<string, number>();
  for (const row of groupedCounts) {
    countByOptionId.set(row.optionId, row._count._all);
  }

  const votedOptionByPostId = new Map<string, string>();
  for (const vote of userPollVotes) {
    votedOptionByPostId.set(vote.postId, vote.optionId);
  }

  const optionsByPostId = new Map<string, PollOptionItem[]>();
  for (const option of options) {
    const list = optionsByPostId.get(option.postId) ?? [];
    list.push({
      id: option.id,
      label: option.label,
      position: option.position,
      votesCount: countByOptionId.get(option.id) ?? 0,
    });
    optionsByPostId.set(option.postId, list);
  }

  const pollByPostId = new Map<string, PostPoll>();
  for (const [postId, postOptions] of optionsByPostId.entries()) {
    const totalVotes = postOptions.reduce(
      (sum, option) => sum + option.votesCount,
      0,
    );
    pollByPostId.set(postId, {
      totalVotes,
      userVotedOptionId: votedOptionByPostId.get(postId) ?? null,
      options: postOptions,
    });
  }

  return pollByPostId;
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
      authorId: true,
      title: true,
      content: true,
      category: true,
      mediaUrl: true,
      mediaThumbnailUrl: true,
      imageUrl: true,
      audioUrl: true,
      audioDurationSec: true,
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
      comments: {
        orderBy: {
          createdAt: "desc",
        },
        take: 2,
        select: {
          id: true,
          content: true,
          createdAt: true,
          author: {
            select: {
              username: true,
            },
          },
        },
      },
    },
  });

  if (posts.length === 0) {
    return [];
  }

  const postIds = posts.map((post) => post.id);

  const [pollOptions, groupedPollCounts, postVotes, userPollVotes] =
    await Promise.all([
      prisma.pollOption.findMany({
        where: {
          postId: { in: postIds },
        },
        orderBy: [{ postId: "asc" }, { position: "asc" }],
        select: {
          id: true,
          postId: true,
          label: true,
          position: true,
        },
      }),
      prisma.pollVote.groupBy({
        by: ["optionId"],
        where: {
          postId: { in: postIds },
        },
        _count: {
          _all: true,
        },
      }),
      currentUserId
        ? prisma.vote.findMany({
            where: {
              userId: currentUserId,
              postId: { in: postIds },
            },
            select: {
              postId: true,
              value: true,
            },
          })
        : Promise.resolve([]),
      currentUserId
        ? prisma.pollVote.findMany({
            where: {
              userId: currentUserId,
              postId: { in: postIds },
            },
            select: {
              postId: true,
              optionId: true,
            },
          })
        : Promise.resolve([]),
    ]);

  const voteByPostId = new Map<string, VoteValue>();
  for (const vote of postVotes) {
    voteByPostId.set(vote.postId, toVoteValue(vote.value));
  }

  const pollByPostId = buildPollByPostId(
    pollOptions,
    groupedPollCounts,
    userPollVotes,
  );

  return posts.map((post) => ({
    ...post,
    currentUserVote: voteByPostId.get(post.id) ?? null,
    poll: pollByPostId.get(post.id) ?? null,
  }));
}

export async function getPostDetail(id: string, currentUserId?: string) {
  const [post, userVote, pollOptions, groupedPollCounts, userPollVotes] =
    await Promise.all([
      prisma.post.findUnique({
        where: { id },
        select: {
          id: true,
          authorId: true,
          title: true,
          content: true,
          category: true,
          mediaUrl: true,
          mediaThumbnailUrl: true,
          imageUrl: true,
          audioUrl: true,
          audioDurationSec: true,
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
      prisma.pollOption.findMany({
        where: { postId: id },
        orderBy: { position: "asc" },
        select: {
          id: true,
          postId: true,
          label: true,
          position: true,
        },
      }),
      prisma.pollVote.groupBy({
        by: ["optionId"],
        where: { postId: id },
        _count: { _all: true },
      }),
      currentUserId
        ? prisma.pollVote.findMany({
            where: {
              userId: currentUserId,
              postId: id,
            },
            select: {
              postId: true,
              optionId: true,
            },
          })
        : Promise.resolve([]),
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

  const pollByPostId = buildPollByPostId(
    pollOptions,
    groupedPollCounts,
    userPollVotes,
  );

  return {
    id: post.id,
    authorId: post.authorId,
    title: post.title,
    content: post.content,
    category: post.category,
    mediaUrl: post.mediaUrl,
    mediaThumbnailUrl: post.mediaThumbnailUrl,
    imageUrl: post.imageUrl,
    audioUrl: post.audioUrl,
    audioDurationSec: post.audioDurationSec,
    score: post.score,
    createdAt: post.createdAt,
    author: post.author,
    currentUserVote: toVoteValue(userVote?.value),
    poll: pollByPostId.get(post.id) ?? null,
    totalComments: post.comments.length,
    comments: rootComments,
  };
}

export type FeedPostItem = Awaited<ReturnType<typeof getFeedPosts>>[number];
export type PostDetailItem = NonNullable<
  Awaited<ReturnType<typeof getPostDetail>>
>;
