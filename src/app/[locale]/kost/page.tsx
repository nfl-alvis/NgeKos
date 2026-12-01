import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import FilterPanel, { type FilterState } from "@/components/FilterPanel";
import PropertyCard from "@/components/PropertyCard";
import KostExploreSearchBar from "@/components/kost/KostExploreSearchBar";
import KostCitylineIllustration from "@/components/kost/KostCitylineIllustration";
import { parseCoordinatesFromParams } from "@/lib/location-distance";
import { listPublicProperties, propertyDto } from "@/server/property-service";
import { getVerifiedProperties, filterAndSortProperties } from "@/lib/data/properties";
import type { Property, Facility, Gender } from "@/lib/data/types";

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://www.ngekos.biz.id";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isEn = locale === "en";

  const title = isEn
    ? "Explore Boarding Houses (Kost) in Malang & Indonesia | NgeKos"
    : "Daftar Kost Murah & Eksklusif Terverifikasi di Malang | NgeKos";

  const description = isEn
    ? "Search verified boarding houses in Malang near UB, UM, Polinema, ITN, UIN. Filter by monthly price, room amenities, and gender (male/female/mixed)."
    : "Cari dan sewa kost terverifikasi di Malang dekat UB, UM, Polinema, ITN, UIN. Filter harga bulanan, fasilitas lengkap (AC, WiFi, K.Mandi Dalam), putra/putri/campur.";

  return {
    title,
    description,
    keywords: [
      "kost malang",
      "cari kost malang",
      "sewa kost malang",
      "kost dekat ub",
      "kost dekat um",
      "kost dekat polinema",
      "kost putri malang",
      "kost putra malang",
      "kost bebas malang",
      "kost campur malang",
      "kost eksklusif malang",
      "ngekos",
    ],
    alternates: {
      canonical: `/${locale}/kost`,
      languages: {
        "id-ID": "/id/kost",
        "en-US": "/en/kost",
      },
    },
    openGraph: {
      title,
      description,
      url: `${BASE_URL}/${locale}/kost`,
      siteName: "NgeKos",
      locale: isEn ? "en_US" : "id_ID",
      type: "website",
      images: [
        {
          url: `${BASE_URL}/assets/hero-bg.png`,
          width: 1200,
          height: 630,
          alt: "Daftar Kost Terverifikasi - NgeKos",
        },
      ],
    },
  };
}

function toUiProperty(dto: ReturnType<typeof propertyDto>): Property {
  return {
    id: dto.id,
    slug: dto.slug,
    name: dto.name,
    tagline: dto.tagline ?? "",
    description: dto.description,
    city: dto.city,
    district: dto.district,
    address: dto.address,
    gender: (dto.gender.toLowerCase() as Gender) ?? "mixed",
    verified: dto.status === "VERIFIED",
    active: dto.status === "VERIFIED",
    rating: dto.rating,
    reviewCount: dto.reviewCount,
    imageSeed: dto.slug,
    facilities: dto.facilities.map((f) => f.key as Facility),
    minPrice: dto.minPrice,
    distanceToCampusM: dto.distanceToCampusM ?? 0,
    latitude: dto.latitude ?? null,
    longitude: dto.longitude ?? null,
    depositAmount: dto.depositAmount,
    depositInfo: dto.depositAmount ? `DP Rp ${dto.depositAmount.toLocaleString("id-ID")}` : "Tanpa deposit",
    verificationStatus: dto.status === "VERIFIED" ? "verified" : dto.status === "REJECTED" ? "rejected" : "pending",
    roomTypes: dto.roomTypes.map((rt) => ({
      id: rt.id,
      name: rt.name,
      pricePerMonth: rt.pricePerMonth,
      available: rt.available,
      total: rt.total,
      sizeM2: rt.sizeM2 ?? 12,
    })),
  };
}

export default async function ListPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    kota?: string;
    max?: string;
    fas?: string | string[];
    gender?: string;
    sort?: string;
    q?: string;
    lat?: string;
    lon?: string;
    avail?: string;
  }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations();

  const referenceLocation = parseCoordinatesFromParams(sp.lat, sp.lon);

  const filterState: FilterState = {
    q: sp.q || "",
    lat: referenceLocation ? String(referenceLocation.lat) : undefined,
    lon: referenceLocation ? String(referenceLocation.lon) : undefined,
    kota: sp.kota || "",
    maxPrice: Number(sp.max) || 0,
    fasilitas: Array.isArray(sp.fas) ? sp.fas : sp.fas ? [sp.fas] : [],
    gender: sp.gender || "",
    sort: sp.sort || (referenceLocation ? "distance-asc" : "rating"),
    onlyAvailable: sp.avail === "1" || sp.avail === "true",
  };

  let filtered: Property[] = [];
  try {
    const genderEnum =
      sp.gender === "male"
        ? "MALE"
        : sp.gender === "female"
          ? "FEMALE"
          : sp.gender === "mixed"
            ? "MIXED"
            : undefined;

    const dbResult = await listPublicProperties({
      q: sp.q?.trim() || undefined,
      city: sp.kota?.trim() || undefined,
      maxPrice: sp.max ? Number(sp.max) : undefined,
      gender: genderEnum,
      sort: (["rating", "price-asc", "price-desc", "newest", "distance-asc"].includes(sp.sort ?? "")
        ? (sp.sort as "rating" | "price-asc" | "price-desc" | "newest" | "distance-asc")
        : "rating"),
      facilities: Array.isArray(sp.fas) ? sp.fas : sp.fas ? [sp.fas] : [],
      page: 1,
      limit: 100,
    });

    const filterOptions = {
      ...filterState,
      userLocation: referenceLocation,
    };

    if (dbResult.items.length > 0) {
      filtered = filterAndSortProperties(dbResult.items.map(toUiProperty), filterOptions, sp.q);
    } else if (!sp.q && !sp.kota && !sp.max && !sp.fas && !sp.gender) {
      filtered = filterAndSortProperties(getVerifiedProperties(), filterOptions);
    } else {
      filtered = [];
    }
  } catch (e) {
    console.error("Failed to load properties from database, falling back to static seed:", e);
    const all = getVerifiedProperties();
    filtered = filterAndSortProperties(all, { ...filterState, userLocation: referenceLocation }, sp.q);
  }

  const searchBarKey = `${filterState.q ?? ""}:${filterState.lat ?? ""}:${filterState.lon ?? ""}`;

  return (
    <>
      {/* Header: editorial title + search bar on left, architectural cityline vector on right */}
      <section className="overflow-hidden border-b border-nk-border bg-nk-bg">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-end gap-8 px-6 pt-12 pb-10 lg:grid-cols-12 lg:gap-10 lg:px-10 lg:pt-16 lg:pb-0">
          <div className="lg:col-span-7 lg:pb-12">
            <h1 className="text-4xl font-light tracking-tight text-nk-text md:text-5xl">
              {t("list.title")}
            </h1>
            <p className="mt-3 max-w-xl text-sm text-nk-text-muted">
              {t("list.subtitle")}
            </p>
            <KostExploreSearchBar key={searchBarKey} state={filterState} />
          </div>

          <div className="flex justify-center lg:col-span-5 lg:justify-end">
            <KostCitylineIllustration className="h-auto w-full max-w-[320px] sm:max-w-[380px] lg:max-w-[440px]" />
          </div>
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-0 border-b border-nk-border lg:grid-cols-[300px_1fr]">
        {/* Sidebar filter */}
        <aside className="border-b border-nk-border p-6 lg:border-b-0 lg:border-r lg:p-8">
          <FilterPanel state={filterState} />
        </aside>

        {/* Grid */}
        <div className="p-6 lg:p-8">
          <p className="mb-8 text-sm text-nk-text-muted">
            {t("list.resultCount", { count: filtered.length })}
          </p>
          {filtered.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((p) => (
                <PropertyCard key={p.slug} property={p} referenceLocation={referenceLocation} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-24 text-center">
              <h3 className="text-xl font-medium tracking-tight text-nk-text">{t("list.emptyTitle")}</h3>
              <p className="mt-2 max-w-sm text-sm text-nk-text-muted">{t("list.emptyBody")}</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}