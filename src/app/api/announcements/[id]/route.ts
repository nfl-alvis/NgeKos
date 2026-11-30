import { z } from "zod";
import { requireUser } from "@/server/auth";
import { deleteAnnouncement } from "@/server/owner-service";
import { withApi } from "@/server/http";

type Context = { params: Promise<{ id: string }> };

export const DELETE = withApi(async (_request: Request, context: Context) => {
  const { id: rawId } = await context.params;
  const id = z.uuid().parse(rawId);
  const { profile } = await requireUser(["OWNER", "ADMIN"]);
  await deleteAnnouncement(profile, id);
  return new Response(null, { status: 204 });
});
