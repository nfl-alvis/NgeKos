import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/server/auth";
import { recordAuditLog } from "@/server/audit-service";
import { parseJson, successResponse, withApi } from "@/server/http";

export const dynamic = "force-dynamic";

function toCitySlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const toggleCitySchema = z.object({
  city: z.string().trim().min(1),
  active: z.boolean(),
});

const LEGAL_POLICY_ROUTES = [
  { slug: "terms", href: "/legal/syarat-ketentuan" },
  { slug: "privacy", href: "/legal/privasi" },
] as const;

export const GET = withApi(async () => {
  await requireUser(["ADMIN"]);

  const [verifiedProps, savedCities, faqs] = await Promise.all([
    prisma.property.findMany({
      where: { status: "VERIFIED", deletedAt: null },
      select: {
        city: true,
        _count: {
          select: {
            roomUnits: { where: { deletedAt: null } },
          },
        },
      },
    }),
    prisma.popularCity.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.faqEntry.findMany({
      where: { active: true },
      orderBy: [{ category: "asc" }, { sortOrder: "asc" }],
    }),
  ]);

  const savedBySlug = new Map(savedCities.map((c) => [c.slug, c]));
  const cityAgg = new Map<
    string,
    { name: string; slug: string; propertyCount: number; roomCount: number }
  >();

  for (const prop of verifiedProps) {
    const cityName = prop.city?.trim();
    if (!cityName) continue;
    const slug = toCitySlug(cityName);
    const prev = cityAgg.get(slug) ?? {
      name: cityName,
      slug,
      propertyCount: 0,
      roomCount: 0,
    };
    cityAgg.set(slug, {
      ...prev,
      propertyCount: prev.propertyCount + 1,
      roomCount: prev.roomCount + Number(prop._count?.roomUnits || 0),
    });
  }

  const cities = [...cityAgg.values()]
    .sort((a, b) => b.propertyCount - a.propertyCount)
    .map((c) => {
      const saved = savedBySlug.get(c.slug);
      return {
        name: c.name,
        slug: c.slug,
        propertyCount: c.propertyCount,
        roomCount: c.roomCount,
        status: (saved?.active === false ? "disembunyikan" : "tayang") as
          | "tayang"
          | "disembunyikan",
      };
    });

  const faqByCategory = new Map<
    string,
    { key: string; itemCount: number; updatedAt: string | null }
  >();
  for (const entry of faqs) {
    const prev = faqByCategory.get(entry.category) ?? {
      key: entry.category,
      itemCount: 0,
      updatedAt: null,
    };
    const iso = entry.updatedAt ? new Date(entry.updatedAt).toISOString() : null;
    faqByCategory.set(entry.category, {
      key: entry.category,
      itemCount: prev.itemCount + 1,
      updatedAt: !prev.updatedAt || (iso && iso > prev.updatedAt) ? iso : prev.updatedAt,
    });
  }

  return successResponse({
    cities,
    faqGroups: [...faqByCategory.values()],
    policyDocs: LEGAL_POLICY_ROUTES.map((d) => ({
      slug: d.slug,
      href: d.href,
      status: "tayang" as const,
    })),
  });
});

export const PATCH = withApi(async (request: Request) => {
  const { profile } = await requireUser(["ADMIN"]);
  const input = await parseJson(request, toggleCitySchema);
  const slug = toCitySlug(input.city);

  const saved = await prisma.popularCity.upsert({
    where: { slug },
    update: { name: input.city, active: input.active },
    create: { slug, name: input.city, active: input.active },
  });

  await recordAuditLog({
    action: "content.city_visibility",
    entityType: "popular_city",
    entityId: saved.id,
    actor: profile,
    request,
    description: `Set city visibility for ${saved.name} to ${saved.active ? "tayang" : "disembunyikan"}`,
    metadata: { city: saved.name, slug: saved.slug, active: saved.active },
  });

  return successResponse({
    slug: saved.slug,
    name: saved.name,
    status: saved.active ? "tayang" : "disembunyikan",
  });
});
