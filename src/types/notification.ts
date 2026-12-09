export type NotificationTypeValue = "POST_COMMENT" | "WALL_MESSAGE";

export type NotificationItem = {
  id: string;
  type: NotificationTypeValue;
  readAt: Date | null;
  createdAt: Date;
  actor: {
    username: string;
    avatarUrl: string | null;
  };
  post: {
    id: string;
    title: string;
  } | null;
};
