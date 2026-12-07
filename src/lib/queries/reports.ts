import { prisma } from "@/lib/prisma";
import type { PostCategory } from "@/generated/prisma/client";
import type { ReportStatusValue, ReportVoteChoiceValue } from "@/validators/report";

export type OpenReportItem = {
  id: string;
  postId: string;
  reason: string;
  createdAt: Date;
  reporterUsername: string;
  deleteVotes: number;
  keepVotes: number;
  totalVotes: number;
  currentUserChoice: ReportVoteChoiceValue | null;
  isPostAuthor: boolean;
  post: {
    id: string;
    title: string;
    content: string | null;
    category: PostCategory;
    mediaUrl: string | null;
    createdAt: Date;
    authorUsername: string;
    authorIracingName: string | null;
  };
};

export async function getOpenReports(
  currentUserId?: string,
): Promise<OpenReportItem[]> {
  const reports = await prisma.postReport.findMany({
    where: { status: "OPEN" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      postId: true,
      reason: true,
      createdAt: true,
      reporter: {
        select: { username: true },
      },
      post: {
        select: {
          id: true,
          authorId: true,
          title: true,
          content: true,
          category: true,
          mediaUrl: true,
          createdAt: true,
          author: {
            select: {
              username: true,
              iracingName: true,
            },
          },
        },
      },
    },
  });

  if (reports.length === 0) {
    return [];
  }

  const reportIds = reports.map((report) => report.id);

  const [groupedVotes, userVotes] = await Promise.all([
    prisma.reportVote.groupBy({
      by: ["reportId", "choice"],
      where: {
        reportId: { in: reportIds },
      },
      _count: {
        _all: true,
      },
    }),
    currentUserId
      ? prisma.reportVote.findMany({
          where: {
            userId: currentUserId,
            reportId: { in: reportIds },
          },
          select: {
            reportId: true,
            choice: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const countsByReportId = new Map<
    string,
    { deleteVotes: number; keepVotes: number }
  >();

  for (const row of groupedVotes) {
    const entry = countsByReportId.get(row.reportId) ?? {
      deleteVotes: 0,
      keepVotes: 0,
    };
    if (row.choice === "DELETE") {
      entry.deleteVotes = row._count._all;
    } else if (row.choice === "KEEP") {
      entry.keepVotes = row._count._all;
    }
    countsByReportId.set(row.reportId, entry);
  }

  const userChoiceByReportId = new Map<string, ReportVoteChoiceValue>();
  for (const vote of userVotes) {
    userChoiceByReportId.set(vote.reportId, vote.choice);
  }

  return reports.map((report) => {
    const counts = countsByReportId.get(report.id) ?? {
      deleteVotes: 0,
      keepVotes: 0,
    };

    return {
      id: report.id,
      postId: report.postId,
      reason: report.reason,
      createdAt: report.createdAt,
      reporterUsername: report.reporter.username,
      deleteVotes: counts.deleteVotes,
      keepVotes: counts.keepVotes,
      totalVotes: counts.deleteVotes + counts.keepVotes,
      currentUserChoice: userChoiceByReportId.get(report.id) ?? null,
      isPostAuthor: Boolean(
        currentUserId && report.post.authorId === currentUserId,
      ),
      post: {
        id: report.post.id,
        title: report.post.title,
        content: report.post.content,
        category: report.post.category,
        mediaUrl: report.post.mediaUrl,
        createdAt: report.post.createdAt,
        authorUsername: report.post.author.username,
        authorIracingName: report.post.author.iracingName,
      },
    };
  });
}

export async function getReportStatusByPostIds(
  postIds: string[],
): Promise<Map<string, ReportStatusValue>> {
  if (postIds.length === 0) {
    return new Map();
  }

  const reports = await prisma.postReport.findMany({
    where: {
      postId: { in: postIds },
    },
    select: {
      postId: true,
      status: true,
    },
  });

  const map = new Map<string, ReportStatusValue>();
  for (const report of reports) {
    map.set(report.postId, report.status);
  }
  return map;
}
