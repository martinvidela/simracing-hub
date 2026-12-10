import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const searchQuerySchema = z.object({
  q: z
    .string()
    .optional()
    .transform((value) => (value ?? "").trim().replace(/^@+/, ""))
    .pipe(z.string().max(64, "La búsqueda no puede superar los 64 caracteres.")),
});

const PROFILE_SEARCH_LIMIT = 15;

export async function GET(request: NextRequest) {
  const parsed = searchQuerySchema.safeParse({
    q: request.nextUrl.searchParams.get("q") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Parámetro de búsqueda inválido.",
      },
      { status: 400 },
    );
  }

  const query = parsed.data.q;

  try {
    const profiles =
      query.length === 0
        ? await prisma.profile.findMany({
            orderBy: { createdAt: "desc" },
            take: PROFILE_SEARCH_LIMIT,
            select: {
              id: true,
              username: true,
              iracingName: true,
              avatarUrl: true,
            },
          })
        : await prisma.profile.findMany({
            where: {
              OR: [
                {
                  username: {
                    contains: query,
                    mode: "insensitive",
                  },
                },
                {
                  iracingName: {
                    contains: query,
                    mode: "insensitive",
                  },
                },
              ],
            },
            orderBy: { username: "asc" },
            take: PROFILE_SEARCH_LIMIT,
            select: {
              id: true,
              username: true,
              iracingName: true,
              avatarUrl: true,
            },
          });

    return NextResponse.json(
      { profiles },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    console.error("[api/profiles/search] query failed:", error);
    return NextResponse.json(
      { error: "No pudimos buscar perfiles en este momento." },
      { status: 500 },
    );
  }
}
