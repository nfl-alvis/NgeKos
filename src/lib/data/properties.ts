import type { Property } from "./types";
import { separateFacilities } from "./facilities";
import { haversineDistanceMeters, isValidCoordinatePair, type Coordinates } from "@/lib/location-distance";

export const properties: Property[] = [
  {
    slug: "kost-dparagon-ijen-nirwana",
    name: "D'Paragon Ijen Nirwana",
    tagline: "Kost eksklusif bernuansa asri dekat pusat Kota Malang & UB",
    description:
      "Kost eksklusif mewah di kawasan perumahan Ijen Nirwana. Fasilitas kamar sekelas hotel berbintang dengan AC, springbed queen size, water heater, smart TV, wifi berkecepatan tinggi, serta keamanan one gate system 24 jam dengan CCTV. Lokasi sangat strategis dekat dengan Ijen Boulevard, MOG, UB, dan UM.",
    city: "Malang",
    district: "Klojen",
    address: "Jl. Terusan Ijen Gg. Bareng Lambau No. 883, Bareng, Kec. Klojen, Kota Malang, Jawa Timur 65116",
    latitude: -7.9806412,
    longitude: 112.6189523,
    gender: "mixed",
    verified: true,
    active: true,
    rating: 4.8,
    reviewCount: 312,
    imageSeed: "kost-dparagon-ijen-nirwana",
    facilities: ["wifi", "ac", "bathroom-in", "parking", "kitchen", "laundry", "bed", "wardrobe", "desk", "fridge", "hot-water", "cctv", "access-24h"],
    roomTypes: [
      { id: "dp-deluxe", name: "Deluxe", pricePerMonth: 2100000, available: 4, total: 12, sizeM2: 20 },
      { id: "dp-vip", name: "VIP", pricePerMonth: 2600000, available: 2, total: 6, sizeM2: 25 },
    ],
    minPrice: 2100000,
    distanceToCampusM: 1200,
    depositInfo: "DP Rp 500.000 saat booking, pelunasan saat check-in.",
    verificationStatus: "verified",
    dpAmount: 500000,
  },
  {
    slug: "kost-dparagon-songgolangit",
    name: "D'Paragon Songgolangit",
    tagline: "Kost eksklusif modern 3 menit dari Kampus Polinema & UB",
    description:
      "Kost eksklusif berlokasi sangat dekat dengan gerbang utama Suhat, Polinema, dan Universitas Brawijaya. Dilengkapi fasilitas premium full furnished, AC dingin, kamar mandi dalam dengan pemanas air, WiFi kencang, parkir mobil luas, dan penjagaan keamanan 24 jam.",
    city: "Malang",
    district: "Lowokwaru",
    address: "Jl. Bunga Songgolangit No. 26, Jatimulyo, Kec. Lowokwaru, Kota Malang, Jawa Timur 65141",
    latitude: -7.9431805,
    longitude: 112.6178921,
    gender: "mixed",
    verified: true,
    active: true,
    rating: 4.7,
    reviewCount: 245,
    imageSeed: "kost-dparagon-songgolangit",
    facilities: ["wifi", "ac", "bathroom-in", "parking", "kitchen", "laundry", "bed", "wardrobe", "desk", "hot-water", "cctv", "access-24h"],
    roomTypes: [
      { id: "ds-deluxe", name: "Deluxe", pricePerMonth: 1950000, available: 3, total: 10, sizeM2: 18 },
      { id: "ds-suite", name: "Suite", pricePerMonth: 2400000, available: 1, total: 4, sizeM2: 24 },
    ],
    minPrice: 1950000,
    distanceToCampusM: 650,
    depositInfo: "DP Rp 500.000.",
    verificationStatus: "verified",
    dpAmount: 500000,
  },
  {
    slug: "kost-putri-bu-sastro",
    name: "Kost Putri Bu Sastro",
    tagline: "Hunian asri, aman, dan nyaman khusus mahasiswi dekat Sigura-Gura",
    description:
      "Kost khusus putri yang bersih dan nyaman di kawasan Sigura-Gura. Sangat dekat dengan ITN Malang, UB kampus 2, dan UIN Maliki. Suasana tenang cocok untuk belajar, dapur bersama bersih, kulkas bersama, dan gerbang aman dengan kunci akses mandiri.",
    city: "Malang",
    district: "Lowokwaru",
    address: "Jl. Bendungan Sigura-Gura V No. 23B, Sumbersari, Kec. Lowokwaru, Kota Malang, Jawa Timur 65145",
    latitude: -7.9575124,
    longitude: 112.6108453,
    gender: "female",
    verified: true,
    active: true,
    rating: 4.9,
    reviewCount: 88,
    imageSeed: "kost-putri-bu-sastro",
    facilities: ["wifi", "bathroom-in", "parking", "kitchen", "laundry", "bed", "wardrobe", "desk", "cctv", "access-24h"],
    roomTypes: [
      { id: "bs-standard", name: "Standard", pricePerMonth: 850000, available: 2, total: 8, sizeM2: 14 },
      { id: "bs-deluxe-ac", name: "Deluxe AC", pricePerMonth: 1250000, available: 1, total: 4, sizeM2: 16 },
    ],
    minPrice: 850000,
    distanceToCampusM: 400,
    depositInfo: "DP 1 bulan pertama, tanpa deposit jaminan.",
    verificationStatus: "verified",
    dpAmount: 850000,
  },
  {
    slug: "kost-2nd-home-putri-exclusive",
    name: "2nd Home Putri Exclusive",
    tagline: "Kost putri mewah & estetik di kawasan elit Soekarno Hatta",
    description:
      "Kost eksklusif putri dengan konsep Scandinavian modern di jalan Soekarno Hatta Indah. Kamar serba baru dengan springbed empuk, meja belajar ergonomis, smart door lock, water heater, dan rooftop lounge untuk bersantai. Dekat deretan kuliner hits Suhat dan Polinema.",
    city: "Malang",
    district: "Lowokwaru",
    address: "Jl. Soekarno Hatta Indah I No. 28, Mojolangu, Kec. Lowokwaru, Kota Malang, Jawa Timur 65142",
    latitude: -7.9387412,
    longitude: 112.6241056,
    gender: "female",
    verified: true,
    active: true,
    rating: 4.9,
    reviewCount: 164,
    imageSeed: "kost-2nd-home-putri-exclusive",
    facilities: ["wifi", "ac", "bathroom-in", "parking", "kitchen", "laundry", "bed", "wardrobe", "desk", "fridge", "hot-water", "cctv", "access-24h"],
    roomTypes: [
      { id: "2h-deluxe", name: "Deluxe Queen", pricePerMonth: 1850000, available: 3, total: 10, sizeM2: 18 },
      { id: "2h-premiere", name: "Premiere", pricePerMonth: 2200000, available: 1, total: 4, sizeM2: 22 },
    ],
    minPrice: 1850000,
    distanceToCampusM: 850,
    depositInfo: "DP Rp 500.000.",
    verificationStatus: "verified",
    dpAmount: 500000,
  },
  {
    slug: "kost-denta-putra",
    name: "Kost Denta Putra",
    tagline: "Kost putra bersih & strategis di Suhat dekat Polinema & UB",
    description:
      "Kost putra favorit mahasiswa teknik UB & Polinema di Jalan Bunga Andong. Parkiran motor luas berkanopi, internet wifi fiber optik kencang, sirkulasi udara kamar lapang, dan lingkungan aman bebas banjir.",
    city: "Malang",
    district: "Lowokwaru",
    address: "Jl. Bunga Andong Dalam No. 58A, Jatimulyo, Kec. Lowokwaru, Kota Malang, Jawa Timur 65141",
    latitude: -7.9472301,
    longitude: 112.6158945,
    gender: "male",
    verified: true,
    active: true,
    rating: 4.6,
    reviewCount: 92,
    imageSeed: "kost-denta-putra",
    facilities: ["wifi", "bathroom-in", "parking", "kitchen", "bed", "wardrobe", "desk", "cctv", "access-24h"],
    roomTypes: [
      { id: "dp-standard", name: "Standard", pricePerMonth: 900000, available: 3, total: 12, sizeM2: 15 },
      { id: "dp-deluxe-ac", name: "Deluxe AC", pricePerMonth: 1300000, available: 2, total: 6, sizeM2: 16 },
    ],
    minPrice: 900000,
    distanceToCampusM: 500,
    depositInfo: "DP Rp 300.000.",
    verificationStatus: "verified",
    dpAmount: 300000,
  },
  {
    slug: "kost-compact-room-candi-mendut",
    name: "Compact Room Candi Mendut",
    tagline: "Kost minimalis modern & tenang di kawasan Candi Malang",
    description:
      "Hunian kost berdesain compact industrial minimalis. Dilengkapi fasilitas kerja WFH/belajar yang kondusif, AC, smart TV, kamar mandi dalam bersih, dapur bersama komplit, dan ruang komunal luas. Sangat dekat dengan Jl. Soekarno Hatta dan ABM (STIE Malangkucecwara).",
    city: "Malang",
    district: "Lowokwaru",
    address: "Jl. Candi Mendut VI No. 6, Mojolangu, Kec. Lowokwaru, Kota Malang, Jawa Timur 65142",
    latitude: -7.9398124,
    longitude: 112.6310452,
    gender: "mixed",
    verified: true,
    active: true,
    rating: 4.7,
    reviewCount: 115,
    imageSeed: "kost-compact-room-candi-mendut",
    facilities: ["wifi", "ac", "bathroom-in", "parking", "kitchen", "bed", "wardrobe", "desk", "hot-water", "cctv"],
    roomTypes: [
      { id: "cr-standard", name: "Compact Standard", pricePerMonth: 1400000, available: 2, total: 8, sizeM2: 16 },
      { id: "cr-balcony", name: "Compact Balcony", pricePerMonth: 1750000, available: 1, total: 4, sizeM2: 19 },
    ],
    minPrice: 1400000,
    distanceToCampusM: 1100,
    depositInfo: "DP Rp 500.000.",
    verificationStatus: "verified",
    dpAmount: 500000,
  },
  {
    slug: "kost-rahardian-putri-griyashanta",
    name: "Kost Rahardian Putri Griyashanta",
    tagline: "Kost putri eksklusif di perumahan Griyashanta persis seberang RSUB",
    description:
      "Terletak di dalam Perumahan Griyashanta Executive yang tenang dan aman dengan security cluster 24 jam. Jalan kaki hanya 5 menit ke Rumah Sakit UB, Fakultas Kedokteran, dan Fakultas Teknik UB. Kamar lapang ber-AC dengan perabotan kayu jati berkualitas.",
    city: "Malang",
    district: "Lowokwaru",
    address: "Perumahan Griyashanta Executive Blok M-353, Mojolangu, Kec. Lowokwaru, Kota Malang, Jawa Timur 65142",
    latitude: -7.9419541,
    longitude: 112.6202148,
    gender: "female",
    verified: true,
    active: true,
    rating: 4.8,
    reviewCount: 138,
    imageSeed: "kost-rahardian-putri-griyashanta",
    facilities: ["wifi", "ac", "bathroom-in", "parking", "kitchen", "laundry", "bed", "wardrobe", "desk", "fridge", "hot-water", "cctv"],
    roomTypes: [
      { id: "rp-deluxe", name: "Deluxe", pricePerMonth: 1650000, available: 2, total: 8, sizeM2: 18 },
      { id: "rp-executive", name: "Executive", pricePerMonth: 2000000, available: 1, total: 4, sizeM2: 22 },
    ],
    minPrice: 1650000,
    distanceToCampusM: 350,
    depositInfo: "DP Rp 500.000.",
    verificationStatus: "verified",
    dpAmount: 500000,
  },
  {
    slug: "kost-siguragura-cozy-kos",
    name: "Sigura-Gura Cozy Kos",
    tagline: "Kost campur modern, bersih, dekat ITN & UB",
    description:
      "Kost campur yang rapi dengan konsep modern coliving. Lokasi emas tepat di sentra kuliner Sigura-gura Barat. Dekat ITN kampus 1, Universitas Brawijaya, dan UIN Maliki. Akses 24 jam dengan fingerprint lock dan CCTV di setiap koridor.",
    city: "Malang",
    district: "Sukun",
    address: "Jl. Bendungan Sigura-gura Barat No. 12, Karangbesuki, Kec. Sukun, Kota Malang, Jawa Timur 65149",
    latitude: -7.9598214,
    longitude: 112.6075412,
    gender: "mixed",
    verified: true,
    active: true,
    rating: 4.6,
    reviewCount: 79,
    imageSeed: "kost-siguragura-cozy-kos",
    facilities: ["wifi", "ac", "bathroom-in", "parking", "kitchen", "bed", "wardrobe", "desk", "hot-water", "cctv", "access-24h"],
    roomTypes: [
      { id: "sg-standard", name: "Cozy Standard", pricePerMonth: 1200000, available: 4, total: 10, sizeM2: 15 },
      { id: "sg-ac", name: "Cozy AC", pricePerMonth: 1550000, available: 2, total: 6, sizeM2: 18 },
    ],
    minPrice: 1200000,
    distanceToCampusM: 700,
    depositInfo: "DP Rp 300.000.",
    verificationStatus: "verified",
    dpAmount: 300000,
  },
  {
    slug: "kost-dparagon-bukit-dieng",
    name: "D'Paragon Bukit Dieng",
    tagline: "Kost premium resort-style dengan parkir luas di Lembah Dieng",
    description:
      "Kost eksklusif dengan view pegunungan dan suasana asri tenang di kawasan Bukit Dieng Malang. Cocok untuk mahasiswa Universitas Merdeka (UNMER), UB, maupun pekerja profesional. Fasilitas lengkap setara hotel dengan housekeeping berkala dan parkir mobil terlindung.",
    city: "Malang",
    district: "Sukun",
    address: "Jl. Bukit Dieng Blok H-1, Pisang Candi, Kec. Sukun, Kota Malang, Jawa Timur 65146",
    latitude: -7.9754123,
    longitude: 112.6035128,
    gender: "mixed",
    verified: true,
    active: true,
    rating: 4.8,
    reviewCount: 189,
    imageSeed: "kost-dparagon-bukit-dieng",
    facilities: ["wifi", "ac", "bathroom-in", "parking", "kitchen", "laundry", "bed", "wardrobe", "desk", "fridge", "hot-water", "cctv", "access-24h"],
    roomTypes: [
      { id: "bd-deluxe", name: "Deluxe", pricePerMonth: 1800000, available: 3, total: 12, sizeM2: 20 },
      { id: "bd-vip", name: "VIP Suite", pricePerMonth: 2350000, available: 1, total: 4, sizeM2: 26 },
    ],
    minPrice: 1800000,
    distanceToCampusM: 1400,
    depositInfo: "DP Rp 500.000.",
    verificationStatus: "verified",
    dpAmount: 500000,
  },
  {
    slug: "kost-putra-abah-muchtar",
    name: "Kost Putra Abah Muchtar",
    tagline: "Kost putra nyaman, terjangkau, 5 menit jalan kaki ke gerbang UB",
    description:
      "Kost legendaris dan terawat di jalan Mayjend Panjaitan Gang 13. Sangat dekat dengan Fakultas MIPA, FIA, dan FISIP UB via pintu belakang gerbang Panjaitan (Betek). Lingkungan ramah mahasiswa dengan ratusan warung makan dan fotokopi di sekitarnya.",
    city: "Malang",
    district: "Klojen",
    address: "Jl. Mayjend Panjaitan XIII No. 33, Penanggungan, Kec. Klojen, Kota Malang, Jawa Timur 65113",
    latitude: -7.9521356,
    longitude: 112.6214589,
    gender: "male",
    verified: true,
    active: true,
    rating: 4.5,
    reviewCount: 67,
    imageSeed: "kost-putra-abah-muchtar",
    facilities: ["wifi", "bathroom-in", "parking", "kitchen", "bed", "wardrobe", "desk", "cctv"],
    roomTypes: [
      { id: "am-standard", name: "Standard Non-AC", pricePerMonth: 750000, available: 2, total: 10, sizeM2: 13 },
      { id: "am-ac", name: "Standard AC", pricePerMonth: 1100000, available: 1, total: 4, sizeM2: 15 },
    ],
    minPrice: 750000,
    distanceToCampusM: 300,
    depositInfo: "Tanpa deposit jaminan.",
    verificationStatus: "verified",
    dpAmount: 300000,
  },
  {
    slug: "kost-lunna-gading-kasri",
    name: "Kost Lunna Gading Kasri",
    tagline: "Kost campur estetik dekat Ijen Boulevard & Stasiun Malang",
    description:
      "Kost bergaya industrial Scandinavian di area tenang Gading Kasri. Menawarkan suasana hening di tengah pusat kota, kamar mandi modern dengan rainfall shower dan water heater, kasur berkualitas tinggi, serta coworking lounge.",
    city: "Malang",
    district: "Klojen",
    address: "Jl. Gading No. 11B, Gading Kasri, Kec. Klojen, Kota Malang, Jawa Timur 65115",
    latitude: -7.9732145,
    longitude: 112.6187541,
    gender: "mixed",
    verified: true,
    active: true,
    rating: 4.7,
    reviewCount: 103,
    imageSeed: "kost-lunna-gading-kasri",
    facilities: ["wifi", "ac", "bathroom-in", "parking", "kitchen", "bed", "wardrobe", "desk", "hot-water", "cctv", "access-24h"],
    roomTypes: [
      { id: "lg-standard", name: "Standard Studio", pricePerMonth: 1500000, available: 2, total: 8, sizeM2: 17 },
      { id: "lg-deluxe", name: "Deluxe Studio", pricePerMonth: 1850000, available: 1, total: 4, sizeM2: 21 },
    ],
    minPrice: 1500000,
    distanceToCampusM: 1600,
    depositInfo: "DP Rp 500.000.",
    verificationStatus: "verified",
    dpAmount: 500000,
  },
  {
    slug: "kost-putri-cipanas-10",
    name: "Kost Putri Cipanas 10",
    tagline: "Kost putri tertib & nyaman dekat kawasan heritage Ijen",
    description:
      "Kost putri yang asri dan aman di kawasan perumahan Cipanas Klojen. Suasana homey dengan pengawasan ibu kost yang ramah. Fasilitas lengkap termasuk dapur bersih, tempat cuci jemur luas, dan ruang tamu bersama.",
    city: "Malang",
    district: "Klojen",
    address: "Jl. Cipanas No. 10, Rampal Celaket, Kec. Klojen, Kota Malang, Jawa Timur 65111",
    latitude: -7.9658412,
    longitude: 112.6321458,
    gender: "female",
    verified: true,
    active: true,
    rating: 4.6,
    reviewCount: 54,
    imageSeed: "kost-putri-cipanas-10",
    facilities: ["wifi", "bathroom-in", "parking", "kitchen", "laundry", "bed", "wardrobe", "desk", "cctv"],
    roomTypes: [
      { id: "cp-standard", name: "Kamar Standard", pricePerMonth: 800000, available: 3, total: 8, sizeM2: 14 },
      { id: "cp-deluxe", name: "Kamar Deluxe", pricePerMonth: 1150000, available: 1, total: 4, sizeM2: 16 },
    ],
    minPrice: 800000,
    distanceToCampusM: 1800,
    depositInfo: "DP Rp 300.000.",
    verificationStatus: "verified",
    dpAmount: 300000,
  },
  {
    slug: "kost-cakra-kaktus-putra",
    name: "Kost Cakra Kaktus Putra",
    tagline: "Kost putra strategis di sentra kuliner Bunga Kaktus Suhat",
    description:
      "Kost khusus putra di lokasi paling dicari mahasiswa Malang. Terletak di Jalan Bunga Kaktus, tepat di belakang gerbang barat Polinema dan Suhat. Kamar bersih, sirkulasi udara sangat baik, dan lingkungan kondusif.",
    city: "Malang",
    district: "Lowokwaru",
    address: "Jl. Bunga Kaktus No. 4, Jatimulyo, Kec. Lowokwaru, Kota Malang, Jawa Timur 65141",
    latitude: -7.9456123,
    longitude: 112.6163451,
    gender: "male",
    verified: true,
    active: true,
    rating: 4.5,
    reviewCount: 81,
    imageSeed: "kost-cakra-kaktus-putra",
    facilities: ["wifi", "bathroom-in", "parking", "kitchen", "bed", "wardrobe", "desk", "cctv", "access-24h"],
    roomTypes: [
      { id: "ck-standard", name: "Standard", pricePerMonth: 850000, available: 4, total: 10, sizeM2: 14 },
      { id: "ck-ac", name: "AC Room", pricePerMonth: 1200000, available: 1, total: 4, sizeM2: 16 },
    ],
    minPrice: 850000,
    distanceToCampusM: 450,
    depositInfo: "DP Rp 300.000.",
    verificationStatus: "verified",
    dpAmount: 300000,
  },
  {
    slug: "kost-bougenville-summbersari",
    name: "Kost Bougenville Sumbersari",
    tagline: "Asri, sejuk, 5 menit jalan kaki ke gerbang UB & kampus UM",
    description:
      "Kost asri dengan halaman rindang berhias tanaman bunga bougenville di Sumbersari. Suasana sejuk khas Malang dengan area sirkulasi udara terbuka yang lapang. Dekat dengan kampus Universitas Brawijaya (UB) dan Universitas Negeri Malang (UM), Malang Town Square (Matos), dan Transmart.",
    city: "Malang",
    district: "Lowokwaru",
    address: "Jl. Bougenville No. 9, Sumbersari, Kec. Lowokwaru, Kota Malang, Jawa Timur 65145",
    latitude: -7.9554215,
    longitude: 112.6142104,
    gender: "mixed",
    verified: true,
    active: true,
    rating: 4.8,
    reviewCount: 152,
    imageSeed: "kost-bougenville-summbersari",
    facilities: ["wifi", "bathroom-in", "parking", "kitchen", "bed", "wardrobe", "desk", "access-24h"],
    roomTypes: [
      { id: "bv-standard", name: "Standard", pricePerMonth: 850000, available: 3, total: 7, sizeM2: 14 },
      { id: "bv-deluxe", name: "Deluxe", pricePerMonth: 1100000, available: 1, total: 4, sizeM2: 17 },
    ],
    minPrice: 850000,
    distanceToCampusM: 600,
    depositInfo: "Tanpa deposit jaminan.",
    verificationStatus: "verified",
    dpAmount: 300000,
  },
];

export function getVerifiedProperties(): Property[] {
  // PRD v3.6: only VERIFIED + active properties appear in public listing
  return properties.filter((p) => p.verified && p.active);
}

export function getPropertyBySlug(slug: string): Property | undefined {
  const found = properties.find((p) => p.slug === slug);
  return found ? ensureRoomTypeFacilities(found) : undefined;
}

export const SUPPORTED_CITIES = [
  "Bandung",
  "Jakarta",
  "Malang",
  "Semarang",
  "Surabaya",
  "Yogyakarta",
] as const;

export const CITIES = [
  ...new Set([...SUPPORTED_CITIES, ...getVerifiedProperties().map((p) => p.city)]),
].sort();

export interface PropertyFilterState {
  kota?: string;
  maxPrice?: number;
  fasilitas?: string[];
  gender?: string;
  sort?: string;
  onlyAvailable?: boolean;
  userLocation?: Coordinates | null;
}

export function getMinAvailablePrice(
  p: Property | { minPrice: number; roomTypes?: Array<{ pricePerMonth: number; available: number }> }
): number {
  if (!p.roomTypes || p.roomTypes.length === 0) return p.minPrice;
  const available = p.roomTypes.filter((r) => r.available > 0);
  if (available.length > 0) {
    return Math.min(...available.map((r) => r.pricePerMonth));
  }
  return p.minPrice;
}

export function ensureRoomTypeFacilities(property: Property): Property {
  const { roomFacilities } = separateFacilities(property.facilities || []);
  const roomTypes = property.roomTypes.map((rt) => ({
    ...rt,
    facilities: rt.facilities && rt.facilities.length > 0 ? rt.facilities : roomFacilities,
  }));
  return {
    ...property,
    roomTypes,
  };
}

export function getTotalAvailableRooms(
  p: Property | { roomTypes?: Array<{ available: number }> }
): number {
  if (!p.roomTypes || p.roomTypes.length === 0) return 0;
  return p.roomTypes.reduce((sum, r) => sum + (r.available || 0), 0);
}

export function filterAndSortProperties(
  list: Property[],
  filters: PropertyFilterState,
  q?: string
): Property[] {
  const query = q?.trim().toLowerCase();
  const result = list.filter((p) => {
    if (query) {
      const match =
        p.name.toLowerCase().includes(query) ||
        p.city.toLowerCase().includes(query) ||
        p.district.toLowerCase().includes(query) ||
        p.address.toLowerCase().includes(query) ||
        (p.tagline && p.tagline.toLowerCase().includes(query));
      if (!match) return false;
    }
    if (filters.kota && p.city !== filters.kota) return false;

    const minAvail = getMinAvailablePrice(p);
    if (filters.maxPrice && filters.maxPrice > 0 && minAvail > filters.maxPrice) {
      return false;
    }

    if (filters.onlyAvailable && getTotalAvailableRooms(p) === 0) {
      return false;
    }

    if (filters.gender && p.gender !== filters.gender) return false;
    if (filters.fasilitas && filters.fasilitas.length > 0) {
      const pf = new Set(p.facilities);
      if (!filters.fasilitas.every((f) => pf.has(f as any))) return false;
    }
    return true;
  });

  result.sort((a, b) => {
    // Prioritize available properties over 100% full ones
    const aAvail = getTotalAvailableRooms(a);
    const bAvail = getTotalAvailableRooms(b);
    if ((aAvail > 0) !== (bAvail > 0)) {
      return aAvail > 0 ? -1 : 1;
    }

    if (filters.sort === "distance-asc" && filters.userLocation && isValidCoordinatePair(filters.userLocation.lat, filters.userLocation.lon)) {
      const aValid = isValidCoordinatePair(a.latitude, a.longitude);
      const bValid = isValidCoordinatePair(b.latitude, b.longitude);
      if (aValid !== bValid) return aValid ? -1 : 1;
      if (aValid && bValid) {
        const aDist = haversineDistanceMeters(filters.userLocation, {
          lat: a.latitude as number,
          lon: a.longitude as number,
        });
        const bDist = haversineDistanceMeters(filters.userLocation, {
          lat: b.latitude as number,
          lon: b.longitude as number,
        });
        if (aDist !== bDist) return aDist - bDist;
      }
    }
    if (filters.sort === "price-asc") {
      return getMinAvailablePrice(a) - getMinAvailablePrice(b);
    }
    if (filters.sort === "price-desc") {
      return getMinAvailablePrice(b) - getMinAvailablePrice(a);
    }
    return b.rating - a.rating;
  });

  return result;
}
