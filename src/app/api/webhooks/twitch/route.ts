import { createHmac, timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getTwitchLiveStream } from "@/lib/twitch";

const MAX_MESSAGE_AGE_MS = 10 * 60 * 1000;

const notificationSchema = z.object({
  subscription: z.object({ type: z.string() }),
  event: z.object({ broadcaster_user_id: z.string() }),
});

const verificationSchema = z.object({
  challenge: z.string().min(1),
});

function forbidden(): Response {
  return new Response("Forbidden", { status: 403 });
}

function isValidSignature(
  secret: string,
  messageId: string,
  timestamp: string,
  rawBody: string,
  receivedSignature: string,
): boolean {
  const expected =
    "sha256=" +
    createHmac("sha256", secret)
      .update(messageId + timestamp + rawBody)
      .digest("hex");

  const expectedBuffer = Buffer.from(expected, "utf8");
  const receivedBuffer = Buffer.from(receivedSignature, "utf8");

  // timingSafeEqual lanza si las longitudes difieren: validar antes.
  if (expectedBuffer.length !== receivedBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, receivedBuffer);
}

async function handleStreamOnline(broadcasterId: string): Promise<void> {
  const profile = await prisma.profile.findFirst({
    where: { twitchUserId: broadcasterId },
    select: { id: true },
  });

  if (!profile) {
    return;
  }

  let title: string | null = null;
  let gameName: string | null = null;

  try {
    const live = await getTwitchLiveStream(broadcasterId);
    title = live?.title ?? null;
    gameName = live?.gameName ?? null;
  } catch (error) {
    // Helix puede no haber propagado el stream todavía: seguimos con fallback.
    console.error("Helix no disponible en stream.online:", error);
  }

  const resolvedGameName = gameName && gameName.length > 0 ? gameName : "iRacing";

  await prisma.streamStatus.upsert({
    where: { userId: profile.id },
    create: {
      userId: profile.id,
      isLive: true,
      streamTitle: title,
      gameName: resolvedGameName,
      source: "TWITCH_WEBHOOK",
    },
    update: {
      isLive: true,
      streamTitle: title,
      gameName: resolvedGameName,
      source: "TWITCH_WEBHOOK",
    },
  });
}

async function handleStreamOffline(broadcasterId: string): Promise<void> {
  const profile = await prisma.profile.findFirst({
    where: { twitchUserId: broadcasterId },
    select: { id: true },
  });

  if (!profile) {
    return;
  }

  // El filtro por source evita pisar avisos manuales del piloto.
  await prisma.streamStatus.updateMany({
    where: { userId: profile.id, source: "TWITCH_WEBHOOK" },
    data: { isLive: false },
  });
}

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.TWITCH_WEBHOOK_SECRET;

  if (!secret) {
    console.error("TWITCH_WEBHOOK_SECRET no está configurado.");
    return new Response("Server misconfigured", { status: 500 });
  }

  // El body crudo es obligatorio: la firma se calcula sobre los bytes originales.
  const rawBody = await request.text();

  const messageId = request.headers.get("twitch-eventsub-message-id");
  const timestamp = request.headers.get("twitch-eventsub-message-timestamp");
  const signature = request.headers.get("twitch-eventsub-message-signature");
  const messageType = request.headers.get("twitch-eventsub-message-type");

  if (!messageId || !timestamp || !signature || !messageType) {
    return forbidden();
  }

  const timestampMs = Date.parse(timestamp);
  if (
    Number.isNaN(timestampMs) ||
    Date.now() - timestampMs > MAX_MESSAGE_AGE_MS
  ) {
    return forbidden();
  }

  if (!isValidSignature(secret, messageId, timestamp, rawBody, signature)) {
    return forbidden();
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response("Bad Request", { status: 400 });
  }

  if (messageType === "webhook_callback_verification") {
    const parsed = verificationSchema.safeParse(payload);
    if (!parsed.success) {
      return new Response("Bad Request", { status: 400 });
    }

    return new Response(parsed.data.challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  if (messageType === "revocation") {
    return new Response(null, { status: 204 });
  }

  if (messageType === "notification") {
    const parsed = notificationSchema.safeParse(payload);
    if (!parsed.success) {
      return new Response("Bad Request", { status: 400 });
    }

    const { subscription, event } = parsed.data;

    try {
      if (subscription.type === "stream.online") {
        await handleStreamOnline(event.broadcaster_user_id);
      } else if (subscription.type === "stream.offline") {
        await handleStreamOffline(event.broadcaster_user_id);
      } else {
        return new Response(null, { status: 204 });
      }
    } catch (error) {
      console.error("Error procesando notificación de Twitch:", error);
      // 500 => Twitch reintenta la entrega.
      return new Response("Internal Server Error", { status: 500 });
    }

    revalidatePath("/");
    return new Response(null, { status: 200 });
  }

  return new Response(null, { status: 204 });
}
