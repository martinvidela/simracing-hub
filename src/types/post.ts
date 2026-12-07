export type VoteValue = 1 | -1 | null;

export type PollOptionItem = {
  id: string;
  label: string;
  position: number;
  votesCount: number;
};

export type PostPoll = {
  totalVotes: number;
  userVotedOptionId: string | null;
  options: PollOptionItem[];
};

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
