import { z } from "zod";
import { emptyToUndefined } from "@/validators/helpers";

const uuidSchema = z.string().uuid("Identificador inválido.");

export function isValidUuid(value: string): boolean {
  return uuidSchema.safeParse(value).success;
}

export const votePostSchema = z.object({
  postId: z.string().uuid("Identificador de publicación inválido."),
  value: z.union([z.literal(1), z.literal(-1)], {
    error: "El voto debe ser +1 o -1.",
  }),
});

export type VotePostInput = z.infer<typeof votePostSchema>;

export const votePollSchema = z.object({
  postId: z.string().uuid("Identificador de publicación inválido."),
  optionId: z.string().uuid("Identificador de opción inválido."),
});

export type VotePollInput = z.infer<typeof votePollSchema>;

export const createCommentSchema = z.object({
  postId: z.string().uuid("Identificador de publicación inválido."),
  parentId: z.preprocess(
    emptyToUndefined,
    z.string().uuid("Identificador de comentario padre inválido.").optional(),
  ),
  content: z
    .string({
      error: "El comentario es obligatorio.",
    })
    .trim()
    .min(1, "El comentario no puede estar vacío.")
    .max(1000, "El comentario no puede superar los 1000 caracteres."),
});

export type CreateCommentInput = z.infer<typeof createCommentSchema>;
