import { z } from "zod";
import { requireUser } from "@/server/auth";
import { parseJson, successResponse, withApi } from "@/server/http";
import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/server/audit-service";

const noticeSchema = z.object({
  target: z.enum(["owner", "seeker", "semua"]),
  title: z.string().trim().min(4).max(80),
  body: z.string().trim().min(10).max(280),
}).strict();

export const POST = withApi(async (request: Request) => {
  const { profile } = await requireUser(["ADMIN"]);
  const input = await parseJson(request, noticeSchema);

  const roleFilter =
    input.target === "owner"
      ? { role: "OWNER" as const }
      : input.target === "seeker"
        ? { role: "SEEKER" as const }
        : {};

  const targetUsers = await prisma.profile.findMany({
    where: {
      ...roleFilter,
      status: "ACTIVE",
    },
    select: { id: true },
  });

  if (targetUsers.length > 0) {
    await prisma.notification.createMany({
      data: targetUsers.map((u) => ({
        profileId: u.id,
        type: "ANNOUNCEMENT",
        title: input.title,
        body: input.body,
      })),
    });
  }

  await recordAuditLog({
    actor: profile,
    action: "notify.send",
    entityType: "NOTICE",
    entityId: `broadcast-${Date.now()}`,
    description: `Admin ${profile.fullName} broadcasted announcement "${input.title}" to ${input.target}`,
    metadata: {
      target: `${input.target}: ${input.title}`,
      title: input.title,
      body: input.body,
      audience: input.target,
      recipients: targetUsers.length,
    },
    request,
  });

  return successResponse({
    count: targetUsers.length,
    title: input.title,
    target: input.target,
  }, { status: 201 });
});

export const GET = withApi(async () => {
  await requireUser(["ADMIN"]);

  const [notices, auditBroadcasts] = await Promise.all([
    prisma.notification.findMany({
      where: { type: "ANNOUNCEMENT" },
      orderBy: { createdAt: "desc" },
      take: 250,
      select: {
        id: true,
        title: true,
        body: true,
        createdAt: true,
      },
    }),
    prisma.auditLog.findMany({
      where: { action: "notify.send", entityType: "NOTICE" },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        metadata: true,
        createdAt: true,
      },
    }),
  ]);

  const auditMap = new Map<string, { target?: string; recipients?: number }>();
  for (const log of auditBroadcasts) {
    const meta = log.metadata as Record<string, unknown> | null;
    const title = typeof meta?.title === "string" ? meta.title : "";
    const body = typeof meta?.body === "string" ? meta.body : "";
    const key = `${title}|${body}`;
    if (title && !auditMap.has(key)) {
      auditMap.set(key, {
        target: typeof meta?.audience === "string" ? meta.audience : "semua",
        recipients:
          typeof meta?.recipients === "number" ? meta.recipients : undefined,
      });
    }
  }

  const grouped = new Map<
    string,
    {
      id: string;
      title: string;
      body: string;
      target: string;
      count: number;
      auditRecipients?: number;
      sentAt: string;
    }
  >();

  for (const n of notices) {
    const bucket = n.createdAt.toISOString().slice(0, 16);
    const exactKey = `${n.title}|${n.body}|${bucket}`;
    const existing = grouped.get(exactKey);
    if (existing) {
      existing.count += 1;
    } else {
      const meta = auditMap.get(`${n.title}|${n.body}`);
      grouped.set(exactKey, {
        id: n.id,
        title: n.title,
        body: n.body,
        target: meta?.target ?? "semua",
        count: 1,
        auditRecipients: meta?.recipients,
        sentAt: n.createdAt.toISOString(),
      });
    }
  }

  return successResponse(
    [...grouped.values()].map(({ auditRecipients, count, ...rest }) => ({
      ...rest,
      recipients: auditRecipients ?? count,
    })),
  );
});
