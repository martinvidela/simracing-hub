"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import {
  reportPostSchema,
  voteReportSchema,
  type ReportVoteChoiceValue,
} from "@/validators/report";

export type ReportPostResult = {
  ok: boolean;
  requiresAuth?: boolean;
  message?: string;
  error?: string;
};

export type VoteReportResult = {
  ok: boolean;
  requiresAuth?: boolean;
  resolution?: "OPEN" | "DELETED" | "KEPT";
  error?: string;
};

export async function reportPost(input: {
  postId: string;
  reason: string;
}): Promise<ReportPostResult> {
  const parsed = reportPostSchema.safeParse(input);

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message;
    return {
      ok: false,
      error: firstIssue ?? "Revisá el motivo de la denuncia.",
    };
  }

  const { postId, reason } = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      requiresAuth: true,
      error: "Necesitás iniciar sesión para denunciar una publicación.",
    };
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { id: true },
  });

  if (!profile) {
    return {
      ok: false,
      error: "Completá tu perfil de piloto antes de denunciar un post.",
    };
  }

  try {
    const txResult = await prisma.$transaction(async (tx) => {
      const post = await tx.post.findUnique({
        where: { id: postId },
        select: { id: true, authorId: true },
      });

      if (!post) {
        return {
          ok: false as const,
          error: "La publicación no existe o ya fue eliminada.",
        };
      }

      if (post.authorId === user.id) {
        return {
          ok: false as const,
          error: "No podés denunciar tu propia publicación.",
        };
      }

      const existingReport = await tx.postReport.findUnique({
        where: { postId },
        select: { id: true, status: true },
      });

      if (existingReport) {
        return {
          ok: false as const,
          error:
            existingReport.status === "OPEN"
              ? "Esta publicación ya está en revisión en Comisarios."
              : "Comisarios ya evaluó este post y decidió mantenerlo.",
        };
      }

      const createdReport = await tx.postReport.create({
        data: {
          postId,
          reporterId: user.id,
          reason,
        },
        select: { id: true },
      });

      await tx.reportVote.create({
        data: {
          reportId: createdReport.id,
          userId: user.id,
          choice: "DELETE",
        },
      });

      return { ok: true as const };
    });

    if (!txResult.ok) {
      return txResult;
    }
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        ok: false,
        error: "Esta publicación ya tiene un reporte registrado en Comisarios.",
      };
    }

    console.error("Error reporting post:", error);
    return {
      ok: false,
      error: "No pudimos enviar la denuncia a Comisarios. Intentá de nuevo.",
    };
  }

  revalidatePath("/");
  revalidatePath(`/post/${postId}`);
  revalidatePath("/comisarios");

  return {
    ok: true,
    message: "Enviado a Comisarios con tu voto inicial para turbodeletear.",
  };
}

export async function voteReport(input: {
  reportId: string;
  choice: ReportVoteChoiceValue;
}): Promise<VoteReportResult> {
  const parsed = voteReportSchema.safeParse(input);

  if (!parsed.success) {
    return {
      ok: false,
      error: "Datos de voto de Comisarios inválidos.",
    };
  }

  const { reportId, choice } = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      requiresAuth: true,
      error: "Necesitás iniciar sesión para votar en Comisarios.",
    };
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { id: true },
  });

  if (!profile) {
    return {
      ok: false,
      error: "Completá tu perfil de piloto antes de votar en Comisarios.",
    };
  }

  let resolvedPostId: string;
  let resolution: "OPEN" | "DELETED" | "KEPT" = "OPEN";

  try {
    const txResult = await prisma.$transaction(async (tx) => {
      const report = await tx.postReport.findUnique({
        where: { id: reportId },
        select: {
          id: true,
          postId: true,
          status: true,
          post: {
            select: {
              authorId: true,
            },
          },
        },
      });

      if (!report) {
        return {
          ok: false as const,
          error: "El caso ya no existe o fue resuelto.",
        };
      }

      if (report.status !== "OPEN") {
        return {
          ok: false as const,
          error: "Este caso ya fue cerrado por Comisarios.",
        };
      }

      if (report.post.authorId === user.id) {
        return {
          ok: false as const,
          error: "No podés votar en un caso sobre tu propia publicación.",
        };
      }

      await tx.reportVote.upsert({
        where: {
          reportId_userId: {
            reportId,
            userId: user.id,
          },
        },
        create: {
          reportId,
          userId: user.id,
          choice,
        },
        update: {
          choice,
        },
      });

      const groupedCounts = await tx.reportVote.groupBy({
        by: ["choice"],
        where: { reportId },
        _count: { _all: true },
      });

      let deleteVotes = 0;
      let keepVotes = 0;
      for (const row of groupedCounts) {
        if (row.choice === "DELETE") {
          deleteVotes = row._count._all;
        } else if (row.choice === "KEEP") {
          keepVotes = row._count._all;
        }
      }

      const total = deleteVotes + keepVotes;

      if (total >= 5 && deleteVotes * 100 > total * 65) {
        const claimed = await tx.postReport.deleteMany({
          where: { id: reportId, status: "OPEN" },
        });

        if (claimed.count === 1) {
          await tx.post.delete({
            where: { id: report.postId },
          });

          return {
            ok: true as const,
            postId: report.postId,
            resolution: "DELETED" as const,
          };
        }
      } else if (total >= 5 && keepVotes * 100 >= total * 50) {
        const updated = await tx.postReport.updateMany({
          where: { id: reportId, status: "OPEN" },
          data: { status: "KEPT" },
        });

        if (updated.count === 1) {
          return {
            ok: true as const,
            postId: report.postId,
            resolution: "KEPT" as const,
          };
        }
      }

      return {
        ok: true as const,
        postId: report.postId,
        resolution: "OPEN" as const,
      };
    });

    if (!txResult.ok) {
      return txResult;
    }

    resolvedPostId = txResult.postId;
    resolution = txResult.resolution;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        ok: false,
        error: "Se registró un voto simultáneo en este caso. Intentá nuevamente.",
      };
    }

    console.error("Error voting report:", error);
    return {
      ok: false,
      error: "No pudimos registrar tu voto en Comisarios. Intentá de nuevo.",
    };
  }

  revalidatePath("/");
  revalidatePath(`/post/${resolvedPostId}`);
  revalidatePath("/comisarios");

  return {
    ok: true,
    resolution,
  };
}

export async function resolveReportAsAdmin(input: {
  reportId: string;
  choice: ReportVoteChoiceValue;
}): Promise<VoteReportResult> {
  const parsed = voteReportSchema.safeParse(input);

  if (!parsed.success) {
    return {
      ok: false,
      error: "Parámetros de resolución inválidos.",
    };
  }

  const { reportId, choice } = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      requiresAuth: true,
      error: "Necesitás iniciar sesión como administrador.",
    };
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { role: true },
  });

  if (profile?.role !== "ADMIN") {
    return {
      ok: false,
      error: "Solo un administrador puede resolver casos directamente.",
    };
  }

  let resolvedPostId: string;
  let resolution: "DELETED" | "KEPT";

  try {
    const txResult = await prisma.$transaction(async (tx) => {
      const report = await tx.postReport.findUnique({
        where: { id: reportId },
        select: { id: true, postId: true, status: true },
      });

      if (!report) {
        return {
          ok: false as const,
          error: "El caso ya no existe o fue eliminado.",
        };
      }

      if (report.status !== "OPEN") {
        return {
          ok: false as const,
          error: "Este caso ya fue cerrado.",
        };
      }

      if (choice === "DELETE") {
        const claimed = await tx.postReport.deleteMany({
          where: { id: reportId, status: "OPEN" },
        });

        if (claimed.count !== 1) {
          return {
            ok: false as const,
            error: "El caso ya fue resuelto por otro proceso.",
          };
        }

        await tx.post.delete({
          where: { id: report.postId },
        });

        return {
          ok: true as const,
          postId: report.postId,
          resolution: "DELETED" as const,
        };
      }

      const updated = await tx.postReport.updateMany({
        where: { id: reportId, status: "OPEN" },
        data: { status: "KEPT" },
      });

      if (updated.count !== 1) {
        return {
          ok: false as const,
          error: "El caso ya fue resuelto por otro proceso.",
        };
      }

      return {
        ok: true as const,
        postId: report.postId,
        resolution: "KEPT" as const,
      };
    });

    if (!txResult.ok) {
      return txResult;
    }

    resolvedPostId = txResult.postId;
    resolution = txResult.resolution;
  } catch (error) {
    console.error("Error resolving report as admin:", error);
    return {
      ok: false,
      error: "No pudimos resolver el caso. Intentá nuevamente.",
    };
  }

  revalidatePath("/");
  revalidatePath(`/post/${resolvedPostId}`);
  revalidatePath("/comisarios");

  return {
    ok: true,
    resolution,
  };
}
