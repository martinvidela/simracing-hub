import { z } from "zod";
import type { ReportStatus, ReportVoteChoice } from "@/generated/prisma/client";

export const REPORT_VOTE_CHOICES = [
  "DELETE",
  "KEEP",
] as const satisfies readonly ReportVoteChoice[];

export type ReportVoteChoiceValue = (typeof REPORT_VOTE_CHOICES)[number];
export type ReportStatusValue = `${ReportStatus}`;

export const reportPostSchema = z.object({
  postId: z.string().uuid("Identificador de publicación inválido."),
  reason: z
    .string({
      error: "Indicá el motivo de la denuncia.",
    })
    .trim()
    .min(5, "El motivo debe tener al menos 5 caracteres.")
    .max(200, "El motivo no puede superar los 200 caracteres."),
});

export type ReportPostInput = z.infer<typeof reportPostSchema>;

export const voteReportSchema = z.object({
  reportId: z.string().uuid("Identificador de reporte inválido."),
  choice: z.enum(REPORT_VOTE_CHOICES, {
    error: "Seleccioná una opción válida (DELETE o KEEP).",
  }),
});

export type VoteReportInput = z.infer<typeof voteReportSchema>;
