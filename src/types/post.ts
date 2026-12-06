export type VoteValue = 1 | -1 | null;

export type PostCommentItem = {
  id: string;
  parentId: string | null;
  content: string;
  createdAt: Date;
  author: {
    username: string;
    iracingName: string | null;
    avatarUrl: string | null;
  };
};

export type RootPostCommentItem = PostCommentItem & {
  replies: PostCommentItem[];
};
