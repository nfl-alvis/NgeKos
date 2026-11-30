"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useLocale } from "next-intl";
import { Link } from "@/i18n/navigation";
import DashboardShell from "@/components/DashboardShell";
import { useSession } from "@/components/SessionProvider";
import { toast } from "@/hooks/use-toast";
import {
  Building2,
  MapPin,
  Search,
  LocateFixed,
  XCircle,
  BedDouble,
  Camera,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Plus,
  Minus,
  Trash2,
  ShieldCheck,
  Sparkles,
  FileText,
  CreditCard,
  AlertCircle,
  Loader2,
  Bed,
  DoorOpen,
  Bath,
  ImagePlus,
  Wifi,
  Utensils,
  Droplets,
  Refrigerator,
  Video,
  KeyRound,
  Bike,
  Car,
  Wind,
  Armchair,
  Sofa,
  Flower2,
  Cigarette,
  Clock,
  GraduationCap,
  Ban,
  IdCard,
  AlertTriangle,
  Users,
  Briefcase,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { formatIDR } from "@/lib/utils";
import Stepper03 from "@/components/shadcn-space/stepper/stepper-03";
import { motion, AnimatePresence } from "motion/react";

const InteractiveMapPicker = dynamic(
  () => import("@/components/InteractiveMapPicker"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-nk-warm">
        <Loader2 className="size-6 animate-spin text-nk-accent" />
      </div>
    ),
  }
);

const STEPS = [
  { id: 1, labelId: "Data Kos", labelEn: "Property Info", icon: Building2 },
  { id: 2, labelId: "Kamar Kos", labelEn: "Rooms & Pricing", icon: BedDouble },
  { id: 3, labelId: "Foto Kos", labelEn: "Photos", icon: Camera },
  { id: 4, labelId: "Fasilitas", labelEn: "Facilities", icon: Sparkles },
  { id: 5, labelId: "Peraturan", labelEn: "Rules", icon: FileText },
  { id: 6, labelId: "Data Rekening", labelEn: "Payout Bank", icon: CreditCard },
];

const ROOM_SIZE_OPTIONS = [
  { value: "3 x 3 meter", label: "3 x 3 meter" },
  { value: "3 x 4 meter", label: "3 x 4 meter" },
  { value: "4 x 4 meter", label: "4 x 4 meter" },
  { value: "3 x 5 meter", label: "3 x 5 meter" },
  { value: "4 x 5 meter", label: "4 x 5 meter" },
  { value: "Ukuran Lainnya", label: "Ukuran Lainnya" },
];

const SPECIAL_DURATION_OPTIONS = [
  { value: "3 bulan", label: "3 bulan" },
  { value: "6 bulan", label: "6 bulan" },
  { value: "1 tahun", label: "1 tahun" },
  { value: "2 tahun", label: "2 tahun" },
];

const CURFEW_TIME_OPTIONS = [
  { value: "21:00", label: "21:00 WIB" },
  { value: "22:00", label: "22:00 WIB" },
  { value: "23:00", label: "23:00 WIB" },
  { value: "24:00", label: "24:00 WIB" },
];

const NEW_PROP_BANK_OPTIONS = [
  { value: "BCA", label: "Bank Central Asia (BCA)" },
  { value: "Mandiri", label: "Bank Mandiri" },
  { value: "BRI", label: "Bank Rakyat Indonesia (BRI)" },
  { value: "BNI", label: "Bank Negara Indonesia (BNI)" },
  { value: "BSI", label: "Bank Syariah Indonesia (BSI)" },
  { value: "CIMB Niaga", label: "CIMB Niaga" },
  { value: "Permata", label: "Bank Permata" },
  { value: "Bank Jago", label: "Bank Jago" },
];

interface GeoSearchFeature {
  formatted?: string;
  name?: string;
  lat?: number;
  lon?: number;
  street?: string;
  housenumber?: string;
  line1?: string;
  village?: string;
  district?: string;
  city?: string;
  state?: string;
  postcode?: string;
}

function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  label,
  description,
}: {
  checked: boolean;
  onChange: (val: boolean) => void;
  disabled?: boolean;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="flex-1 pr-2">
        <p className="text-sm font-medium text-nk-text">{label}</p>
        {description && (
          <p className="text-xs text-nk-text-muted mt-0.5">{description}</p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
          checked ? "bg-nk-accent" : "bg-nk-border"
        }`}
      >
        <span
          className={`pointer-events-none inline-block size-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

import { DRAFT_STORAGE_KEY, type PropertyFormDraft } from "@/lib/propertyDraft";

export const SAVED_BANK_ACCOUNT_KEY = "ngekos_owner_saved_bank_account";

const PHOTO_SLOTS = [
  { key: "kamarTidur", label: "Foto Kamar Tidur", icon: Bed, required: true },
  { key: "depanKamar", label: "Foto Depan Kamar", icon: DoorOpen, required: true },
  { key: "kamarMandi", label: "Foto Kamar Mandi", icon: Bath, required: true },
  { key: "bangunanKos", label: "Foto Bangunan Kos", icon: Building2, required: true },
  { key: "fasilitasBersama", label: "Foto Fasilitas Bersama", icon: Users, required: true },
  { key: "bangunanJalan", label: "Bangunan dari Jalan", icon: Car, required: true },
  { key: "lainnya", label: "Foto Lainnya", icon: ImagePlus, required: false },
];

const FASILITAS_BERSAMA_UTAMA = [
  { key: "wifi", label: "WiFi Internet", icon: Wifi },
  { key: "parking", label: "Area Parkir (Motor / Mobil)", icon: Bike },
  { key: "kitchen", label: "Dapur Bersama", icon: Utensils },
  { key: "laundry", label: "Mesin Cuci & Jemuran", icon: Sparkles },
  { key: "fridge", label: "Kulkas & Dispenser Bersama", icon: Refrigerator },
  { key: "cctv", label: "CCTV & Keamanan 24 Jam", icon: Video },
  { key: "access-24h", label: "Kunci / Gerbang 24 Jam", icon: KeyRound },
];

const FASILITAS_BERSAMA_TAMBAHAN = [
  { label: "Ruang Tamu Bersama", icon: Users },
  { label: "Petugas Kebersihan Gedung", icon: Sparkles },
  { label: "Ruang Santai / Balkon", icon: Sofa },
  { label: "Air PDAM / Sumur Bor", icon: Droplets },
  { label: "Gazebo / Taman", icon: Flower2 },
  { label: "Area Merokok", icon: Cigarette },
  { label: "Tempat Sampah Terpadu", icon: Trash2 },
];

const ROOM_FACILITY_OPTIONS = [
  { key: "ac", label: "AC", icon: Wind },
  { key: "bathroom-in", label: "Kamar Mandi Dalam", icon: Bath },
  { key: "bed", label: "Kasur", icon: Bed },
  { key: "wardrobe", label: "Lemari Pakaian", icon: Armchair },
  { key: "desk", label: "Meja Belajar", icon: Briefcase },
  { key: "hot-water", label: "Air Panas (Water Heater)", icon: Droplets },
];

export interface ExtraRoomTypeForm {
  id: string;
  name: string;
  ukuranKamar: string;
  totalKamar: number;
  kamarKosong: number;
  hargaBulanan: string;
  facilities: string[];
}

export default function NewPropertyPage() {
  const locale = useLocale();
  const isEn = locale === "en";
  const { user } = useSession();

  const [step, setStep] = useState(1);
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  // -------------------------------------------------------------
  // STEP 1: DATA KOS
  // -------------------------------------------------------------
  const [namaKos, setNamaKos] = useState("");
  const [alamatSearch, setAlamatSearch] = useState("");
  const [searchResults, setSearchResults] = useState<GeoSearchFeature[]>([]);
  const [isSearchingGeo, setIsSearchingGeo] = useState(false);
  const [isReverseGeocoding, setIsReverseGeocoding] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const isUserTypingRef = useRef(false);

  // Map coordinates (default: Bandung / ITB area)
  const [lat, setLat] = useState<number>(-6.8905);
  const [lon, setLon] = useState<number>(107.6104);

  // Section 1: Editable detail lokasi
  const [detailLokasi, setDetailLokasi] = useState("");

  // Section 2: Read-only wilayah administrasi
  const [kelurahan, setKelurahan] = useState("");
  const [kecamatan, setKecamatan] = useState("");
  const [kabupatenKota, setKabupatenKota] = useState("Bandung");
  const [provinsi, setProvinsi] = useState("Jawa Barat");
  const [kodePos, setKodePos] = useState("40132");

  // Wilayah Administrasi gabungan (Contoh: "Rejowinangun, Kotagede, Kota Yogyakarta, DI Yogyakarta 55171")
  const displayWilayah = useMemo(() => {
    const parts: string[] = [];
    if (kelurahan) parts.push(kelurahan);
    if (kecamatan && !parts.includes(kecamatan)) parts.push(kecamatan);
    if (kabupatenKota && !parts.includes(kabupatenKota)) parts.push(kabupatenKota);
    const stateAndZip = [provinsi, kodePos].filter(Boolean).join(" ");
    if (stateAndZip) parts.push(stateAndZip);
    return parts.join(", ");
  }, [kelurahan, kecamatan, kabupatenKota, provinsi, kodePos]);

  // Patokan alamat (opsional)
  const [patokanAlamat, setPatokanAlamat] = useState("");

  // -------------------------------------------------------------
  // STEP 2: KAMAR KOS
  // -------------------------------------------------------------
  const [tipeKamar, setTipeKamar] = useState("Kamar Standar");
  const [gender, setGender] = useState<"MALE" | "FEMALE" | "MIXED">("MIXED");
  const [ukuranKamar, setUkuranKamar] = useState("3 x 3 meter");
  const [totalKamar, setTotalKamar] = useState(5);
  const [kamarKosong, setKamarKosong] = useState(5);
  const [hargaPerbulan, setHargaPerbulan] = useState("1500000");
  const [tipeKamarFacilities, setTipeKamarFacilities] = useState<string[]>([
    "bed",
    "wardrobe",
    "desk",
    "bathroom-in",
    "ac",
  ]);
  const [extraRoomTypes, setExtraRoomTypes] = useState<ExtraRoomTypeForm[]>([]);

  const toggleRoomFacility = (key: string) => {
    setTipeKamarFacilities((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const addExtraRoomType = () => {
    setExtraRoomTypes((prev) => [
      ...prev,
      {
        id: `rt-${Date.now()}`,
        name: `Tipe Kamar ${prev.length + 2}`,
        ukuranKamar: "3 x 4 meter",
        totalKamar: 3,
        kamarKosong: 3,
        hargaBulanan: "1800000",
        facilities: ["bed", "wardrobe", "desk", "bathroom-in", "ac"],
      },
    ]);
  };

  const removeExtraRoomType = (id: string) => {
    setExtraRoomTypes((prev) => prev.filter((rt) => rt.id !== id));
  };

  const updateExtraRoomType = (id: string, updates: Partial<ExtraRoomTypeForm>) => {
    setExtraRoomTypes((prev) =>
      prev.map((rt) => (rt.id === id ? { ...rt, ...updates } : rt))
    );
  };

  const toggleExtraRoomFacility = (id: string, key: string) => {
    setExtraRoomTypes((prev) =>
      prev.map((rt) => {
        if (rt.id !== id) return rt;
        const exists = rt.facilities.includes(key);
        return {
          ...rt,
          facilities: exists
            ? rt.facilities.filter((k) => k !== key)
            : [...rt.facilities, key],
        };
      })
    );
  };

  // 3 Checkboxes under "Apakah Anda ingin:"
  const [enableHargaSpesial, setEnableHargaSpesial] = useState(false);
  const [hargaSpesial, setHargaSpesial] = useState("1350000");
  const [durasiSpesial, setDurasiSpesial] = useState("6 bulan");

  const [enableUangJaminan, setEnableUangJaminan] = useState(false);
  const [persenDp, setPersenDp] = useState(20);
  const [nominalJaminan, setNominalJaminan] = useState("300000");

  const [enableBiayaTambahan, setEnableBiayaTambahan] = useState(false);
  const [biayaTambahanList, setBiayaTambahanList] = useState<
    { id: string; nominal: string; nama: string }[]
  >([{ id: "fee-1", nominal: "50000", nama: "Biaya Kebersihan & Sampah" }]);

  // -------------------------------------------------------------
  // STEP 3: FOTO & FASILITAS
  // -------------------------------------------------------------
  // 7 photo slots
  const [photos, setPhotos] = useState<{ [key: string]: string }>({
    kamarTidur: "",
    depanKamar: "",
    kamarMandi: "",
    bangunanKos: "",
    fasilitasBersama: "",
    bangunanJalan: "",
    lainnya: "",
  });

  // Fasilitas Dasar (Wajib dicentang)
  const [fasilitasDasar, setFasilitasDasar] = useState<string[]>([
    "Kamar Mandi Dalam",
    "Kasur",
    "Bantal",
    "Ventilasi",
    "WiFi",
    "Kunci Gerbang 24 Jam",
    "Parkir Motor",
  ]);

  // Fasilitas Lanjutan (Opsional)
  const [fasilitasLanjutan, setFasilitasLanjutan] = useState<string[]>([
    "Lemari Baju",
    "Meja Belajar",
    "Kloset Duduk",
  ]);

  // Fasilitas Bersama (Gedung)
  const [fasilitasBersama, setFasilitasBersama] = useState<string[]>([
    "WiFi Internet",
    "Area Parkir (Motor / Mobil)",
    "Dapur Bersama",
    "CCTV & Keamanan 24 Jam",
  ]);

  const [deskripsiKos, setDeskripsiKos] = useState(
    "Kos nyaman, aman, dan tenang di lingkungan strategis dekat kampus dan pusat perbelanjaan. Bangunan bersih terawat dengan sirkulasi udara baik."
  );

  // Step 5: Peraturan Kos interactive states
  const [peraturanAccordionOpen, setPeraturanAccordionOpen] = useState(true);
  const [kriteriaPenyewa, setKriteriaPenyewa] = useState("Bisa untuk Semua");
  const [kapasitasMaksimal, setKapasitasMaksimal] = useState(1);
  const [bolehBawaAnak, setBolehBawaAnak] = useState(false);
  const [wajibKartuKeluarga, setWajibKartuKeluarga] = useState(true);
  const [bolehPasutri, setBolehPasutri] = useState(false);
  const [wajibBukuNikah, setWajibBukuNikah] = useState(true);
  const [wajibKtp, setWajibKtp] = useState(true);
  const [bolehBawaHewan, setBolehBawaHewan] = useState(false);

  // Sub-accordions in Peraturan Kos
  const [subAccordionOpen, setSubAccordionOpen] = useState<{
    jamMalam: boolean;
    larangan: boolean;
    tamu: boolean;
    lainnya: boolean;
  }>({
    jamMalam: false,
    larangan: false,
    tamu: false,
    lainnya: false,
  });

  const toggleSubAccordion = (key: keyof typeof subAccordionOpen) => {
    setSubAccordionOpen((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const [aksesJamMalam, setAksesJamMalam] = useState("Akses 24 jam");
  const [jamMalamText, setJamMalamText] = useState("23:00");
  const [laranganPenyewa, setLaranganPenyewa] = useState<string[]>([
    "Dilarang merokok di dalam kamar",
    "Dilarang membawa minuman keras dan obat-obatan terlarang",
  ]);
  const [bolehTerimaTamu, setBolehTerimaTamu] = useState(true);
  const [peraturanTamu, setPeraturanTamu] = useState<string[]>([
    "Dilarang membawa tamu lawan jenis ke dalam kamar",
  ]);
  const [peraturanLainnya, setPeraturanLainnya] = useState<string[]>([
    "Denda atas kerusakan fasilitas atau barang inventaris kos",
  ]);

  // Derive compiled regulations directly via useMemo (no cascading setState effect)
  const peraturanKos = useMemo(() => {
    const compiled: string[] = [];
    if (kriteriaPenyewa && kriteriaPenyewa !== "Bisa untuk Semua") {
      compiled.push(kriteriaPenyewa);
    }
    if (kapasitasMaksimal) {
      compiled.push(`Maks. ${kapasitasMaksimal} orang per kamar`);
    }
    if (wajibKtp) {
      compiled.push("Wajib sertakan KTP saat pengajuan sewa");
    }
    if (bolehPasutri) {
      compiled.push("Boleh untuk pasutri");
      if (wajibBukuNikah) compiled.push("Wajib sertakan buku nikah saat pengajuan sewa");
    }
    if (bolehBawaAnak) {
      compiled.push("Boleh bawa anak");
      if (wajibKartuKeluarga) compiled.push("Wajib sertakan kartu keluarga saat pengajuan sewa");
    }
    if (bolehBawaHewan) {
      compiled.push("Boleh bawa hewan");
    }
    if (aksesJamMalam === "Akses 24 jam") {
      compiled.push("Akses 24 Jam");
    } else if (jamMalamText) {
      compiled.push(`Ada jam malam (${jamMalamText})`);
    }
    laranganPenyewa.forEach((r) => compiled.push(r));
    if (bolehTerimaTamu) {
      peraturanTamu.forEach((r) => compiled.push(r));
    } else {
      compiled.push("Tidak diperkenankan menerima tamu");
    }
    peraturanLainnya.forEach((r) => compiled.push(r));
    return compiled;
  }, [
    kriteriaPenyewa,
    kapasitasMaksimal,
    bolehBawaAnak,
    wajibKartuKeluarga,
    bolehPasutri,
    wajibBukuNikah,
    wajibKtp,
    bolehBawaHewan,
    aksesJamMalam,
    jamMalamText,
    laranganPenyewa,
    bolehTerimaTamu,
    peraturanTamu,
    peraturanLainnya,
  ]);

  // -------------------------------------------------------------
  // STEP 6: DATA REKENING
  // -------------------------------------------------------------
  const [namaPemilik, setNamaPemilik] = useState("");
  const [namaBank, setNamaBank] = useState("BCA");
  const [nomorRekening, setNomorRekening] = useState("");
  const [namaPemilikRekening, setNamaPemilikRekening] = useState("");
  const [simpanRekeningUtama, setSimpanRekeningUtama] = useState(true);
  const [isUsingSavedAccount, setIsUsingSavedAccount] = useState(false);
  const [samaDenganNamaAkun, setSamaDenganNamaAkun] = useState(true);

  const didInitBankRef = useRef(false);
  useEffect(() => {
    if (didInitBankRef.current) return;
    didInitBankRef.current = true;
    const ownerDefaultName = user?.name;
    Promise.resolve().then(() => {
      let hasAccount = false;
      try {
        const savedRaw = localStorage.getItem(SAVED_BANK_ACCOUNT_KEY);
        if (savedRaw) {
          const saved = JSON.parse(savedRaw);
          if (saved?.accountNumber) {
            hasAccount = true;
            if (saved.bank) setNamaBank(saved.bank);
            setNomorRekening((prev) => prev || saved.accountNumber);
            if (saved.accountHolder) setNamaPemilikRekening((prev) => prev || saved.accountHolder);
            if (saved.ownerName) setNamaPemilik((prev) => prev || saved.ownerName);
            setIsUsingSavedAccount(true);
          }
        }
      } catch {}

      if (ownerDefaultName && !hasAccount) {
        setNamaPemilik((prev) => prev || ownerDefaultName);
        setNamaPemilikRekening((prev) => prev || ownerDefaultName);
      }
    });
  }, [user?.name]);

  const handleNamaPemilikChange = (val: string) => {
    setNamaPemilik(val);
    if (samaDenganNamaAkun) {
      setNamaPemilikRekening(val);
    }
  };

  const handleNomorRekeningChange = (val: string) => {
    const cleaned = val.replace(/\D/g, "");
    setNomorRekening(cleaned);
    setIsUsingSavedAccount(false);
  };

  // -------------------------------------------------------------
  // DRAFT STATE & AUTO-SAVE / RESTORE LOGIC
  // -------------------------------------------------------------
  const [hasDraftLoaded, setHasDraftLoaded] = useState(false);
  const [showDraftNotice, setShowDraftNotice] = useState(false);
  const [savedDraft, setSavedDraft] = useState<PropertyFormDraft | null>(null);

  const draftRef = useRef<PropertyFormDraft | null>(null);
  useEffect(() => {
    draftRef.current = {
      step,
      namaKos,
      alamatSearch,
      lat,
      lon,
      detailLokasi,
      kelurahan,
      kecamatan,
      kabupatenKota,
      provinsi,
      kodePos,
      patokanAlamat,
      tipeKamar,
      gender,
      ukuranKamar,
      totalKamar,
      kamarKosong,
      hargaPerbulan,
      tipeKamarFacilities,
      extraRoomTypes,
      enableHargaSpesial,
      hargaSpesial,
      durasiSpesial,
      enableUangJaminan,
      persenDp,
      nominalJaminan,
      enableBiayaTambahan,
      biayaTambahanList,
      photos,
      fasilitasDasar,
      fasilitasLanjutan,
      fasilitasBersama,
      peraturanKos,
      kriteriaPenyewa,
      kapasitasMaksimal,
      bolehBawaAnak,
      wajibKartuKeluarga,
      bolehPasutri,
      wajibBukuNikah,
      wajibKtp,
      bolehBawaHewan,
      aksesJamMalam,
      jamMalamText,
      laranganPenyewa,
      bolehTerimaTamu,
      peraturanTamu,
      peraturanLainnya,
      deskripsiKos,
      namaPemilik,
      namaBank,
      nomorRekening,
      namaPemilikRekening,
      savedAt: Date.now(),
    };
  }, [
    step,
    namaKos,
    alamatSearch,
    lat,
    lon,
    detailLokasi,
    kelurahan,
    kecamatan,
    kabupatenKota,
    provinsi,
    kodePos,
    patokanAlamat,
    tipeKamar,
    gender,
    ukuranKamar,
    totalKamar,
    kamarKosong,
    hargaPerbulan,
    tipeKamarFacilities,
    extraRoomTypes,
    enableHargaSpesial,
    hargaSpesial,
    durasiSpesial,
    enableUangJaminan,
    persenDp,
    nominalJaminan,
    enableBiayaTambahan,
    biayaTambahanList,
    photos,
    fasilitasDasar,
    fasilitasLanjutan,
    fasilitasBersama,
    peraturanKos,
    kriteriaPenyewa,
    kapasitasMaksimal,
    bolehBawaAnak,
    wajibKartuKeluarga,
    bolehPasutri,
    wajibBukuNikah,
    wajibKtp,
    bolehBawaHewan,
    aksesJamMalam,
    jamMalamText,
    laranganPenyewa,
    bolehTerimaTamu,
    peraturanTamu,
    peraturanLainnya,
    deskripsiKos,
    namaPemilik,
    namaBank,
    nomorRekening,
    namaPemilikRekening,
  ]);

  const applyDraft = (draft: PropertyFormDraft) => {
    if (draft.step) setStep(draft.step);
    if (draft.namaKos !== undefined) setNamaKos(draft.namaKos);
    if (draft.alamatSearch !== undefined) setAlamatSearch(draft.alamatSearch);
    if (draft.lat !== undefined) setLat(draft.lat);
    if (draft.lon !== undefined) setLon(draft.lon);
    if (draft.detailLokasi !== undefined) setDetailLokasi(draft.detailLokasi);
    if (draft.kelurahan !== undefined) setKelurahan(draft.kelurahan);
    if (draft.kecamatan !== undefined) setKecamatan(draft.kecamatan);
    if (draft.kabupatenKota !== undefined) setKabupatenKota(draft.kabupatenKota);
    if (draft.provinsi !== undefined) setProvinsi(draft.provinsi);
    if (draft.kodePos !== undefined) setKodePos(draft.kodePos);
    if (draft.patokanAlamat !== undefined) setPatokanAlamat(draft.patokanAlamat);

    if (draft.tipeKamar !== undefined) setTipeKamar(draft.tipeKamar);
    if (draft.gender !== undefined) setGender(draft.gender);
    if (draft.ukuranKamar !== undefined) setUkuranKamar(draft.ukuranKamar);
    if (draft.totalKamar !== undefined) setTotalKamar(draft.totalKamar);
    if (draft.kamarKosong !== undefined) setKamarKosong(draft.kamarKosong);
    if (draft.hargaPerbulan !== undefined) setHargaPerbulan(draft.hargaPerbulan);
    if (draft.tipeKamarFacilities !== undefined) setTipeKamarFacilities(draft.tipeKamarFacilities);
    if (draft.extraRoomTypes !== undefined) setExtraRoomTypes(draft.extraRoomTypes);

    if (draft.enableHargaSpesial !== undefined) setEnableHargaSpesial(draft.enableHargaSpesial);
    if (draft.hargaSpesial !== undefined) setHargaSpesial(draft.hargaSpesial);
    if (draft.durasiSpesial !== undefined) setDurasiSpesial(draft.durasiSpesial);

    if (draft.enableUangJaminan !== undefined) setEnableUangJaminan(draft.enableUangJaminan);
    if (draft.persenDp !== undefined) setPersenDp(draft.persenDp);
    if (draft.nominalJaminan !== undefined) setNominalJaminan(draft.nominalJaminan);

    if (draft.enableBiayaTambahan !== undefined) setEnableBiayaTambahan(draft.enableBiayaTambahan);
    if (draft.biayaTambahanList !== undefined) setBiayaTambahanList(draft.biayaTambahanList);

    if (draft.photos !== undefined) setPhotos(draft.photos);
    if (draft.fasilitasDasar !== undefined) setFasilitasDasar(draft.fasilitasDasar);
    if (draft.fasilitasLanjutan !== undefined) setFasilitasLanjutan(draft.fasilitasLanjutan);
    if (draft.fasilitasBersama !== undefined) setFasilitasBersama(draft.fasilitasBersama);
    if (draft.kriteriaPenyewa !== undefined) setKriteriaPenyewa(draft.kriteriaPenyewa);
    if (draft.kapasitasMaksimal !== undefined) setKapasitasMaksimal(draft.kapasitasMaksimal);
    if (draft.bolehBawaAnak !== undefined) setBolehBawaAnak(draft.bolehBawaAnak);
    if (draft.wajibKartuKeluarga !== undefined) setWajibKartuKeluarga(draft.wajibKartuKeluarga);
    if (draft.bolehPasutri !== undefined) setBolehPasutri(draft.bolehPasutri);
    if (draft.wajibBukuNikah !== undefined) setWajibBukuNikah(draft.wajibBukuNikah);
    if (draft.wajibKtp !== undefined) setWajibKtp(draft.wajibKtp);
    if (draft.bolehBawaHewan !== undefined) setBolehBawaHewan(draft.bolehBawaHewan);
    if (draft.aksesJamMalam !== undefined) setAksesJamMalam(draft.aksesJamMalam);
    if (draft.jamMalamText !== undefined) setJamMalamText(draft.jamMalamText);
    if (draft.laranganPenyewa !== undefined) setLaranganPenyewa(draft.laranganPenyewa);
    if (draft.bolehTerimaTamu !== undefined) setBolehTerimaTamu(draft.bolehTerimaTamu);
    if (draft.peraturanTamu !== undefined) setPeraturanTamu(draft.peraturanTamu);
    if (draft.peraturanLainnya !== undefined) setPeraturanLainnya(draft.peraturanLainnya);
    if (draft.deskripsiKos !== undefined) setDeskripsiKos(draft.deskripsiKos);

    if (draft.namaPemilik !== undefined) setNamaPemilik(draft.namaPemilik);
    if (draft.namaBank !== undefined) setNamaBank(draft.namaBank);
    if (draft.nomorRekening !== undefined) setNomorRekening(draft.nomorRekening);
    if (draft.namaPemilikRekening !== undefined) setNamaPemilikRekening(draft.namaPemilikRekening);
  };

  // 1. Muat draf yang tersimpan saat pertama kali halaman dibuka
  // Decoupled: Hanya auto-restore jika URL memiliki param ?resume=draft.
  // Jika membuka "Tambah Kos" biasa, mulai selalu dari Langkah 1 dan tampilkan banner tawaran.
  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
        if (raw) {
          const draft: PropertyFormDraft = JSON.parse(raw);
          const hasMeaningfulData = Boolean(
            (draft.namaKos && draft.namaKos.trim().length > 0) ||
            (draft.detailLokasi && draft.detailLokasi.trim().length > 0) ||
            (draft.step && draft.step > 1) ||
            (draft.nomorRekening && draft.nomorRekening.trim().length > 0)
          );

          if (hasMeaningfulData) {
            setSavedDraft(draft);
            const isResumeParam =
              typeof window !== "undefined" &&
              (new URLSearchParams(window.location.search).get("resume") === "draft" ||
               new URLSearchParams(window.location.search).get("draft") === "true");

            if (isResumeParam) {
              applyDraft(draft);
              setShowDraftNotice(false);
            } else {
              setStep(1);
              setShowDraftNotice(true);
            }
          }
        }
      } catch (e) {
        console.error("Gagal memuat draf properti:", e);
      } finally {
        setHasDraftLoaded(true);
      }
    });
  }, []);

  // 2. Fungsi simpan draf ke localStorage
  const saveDraftToStorage = () => {
    if (!draftRef.current) return;
    const d = draftRef.current;
    const hasProgress = Boolean(
      (d.namaKos && d.namaKos.trim().length > 0) ||
      (d.detailLokasi && d.detailLokasi.trim().length > 0) ||
      d.step > 1 ||
      (d.nomorRekening && d.nomorRekening.trim().length > 0)
    );
    if (hasProgress) {
      try {
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(d));
      } catch (err) {
        console.error("Gagal menyimpan draf:", err);
      }
    }
  };

  // 3. Simpan draf otomatis tiap ada perubahan
  useEffect(() => {
    if (!hasDraftLoaded) return;
    const timer = setTimeout(() => {
      saveDraftToStorage();
    }, 400);
    return () => clearTimeout(timer);
  }, [
    hasDraftLoaded,
    step,
    namaKos,
    alamatSearch,
    lat,
    lon,
    detailLokasi,
    kelurahan,
    kecamatan,
    kabupatenKota,
    provinsi,
    kodePos,
    patokanAlamat,
    tipeKamar,
    gender,
    ukuranKamar,
    totalKamar,
    kamarKosong,
    hargaPerbulan,
    tipeKamarFacilities,
    extraRoomTypes,
    enableHargaSpesial,
    hargaSpesial,
    durasiSpesial,
    enableUangJaminan,
    persenDp,
    nominalJaminan,
    enableBiayaTambahan,
    biayaTambahanList,
    photos,
    fasilitasDasar,
    fasilitasLanjutan,
    fasilitasBersama,
    peraturanKos,
    kriteriaPenyewa,
    kapasitasMaksimal,
    bolehBawaAnak,
    wajibKartuKeluarga,
    bolehPasutri,
    wajibBukuNikah,
    wajibKtp,
    bolehBawaHewan,
    aksesJamMalam,
    jamMalamText,
    laranganPenyewa,
    bolehTerimaTamu,
    peraturanTamu,
    peraturanLainnya,
    deskripsiKos,
    namaPemilik,
    namaBank,
    nomorRekening,
    namaPemilikRekening,
  ]);

  // 4. Simpan draf saat meninggalkan halaman (unmount / navigasi / pagehide / reload)
  useEffect(() => {
    const handleExit = () => {
      saveDraftToStorage();
    };

    window.addEventListener("pagehide", handleExit);
    window.addEventListener("beforeunload", handleExit);

    return () => {
      handleExit();
      window.removeEventListener("pagehide", handleExit);
      window.removeEventListener("beforeunload", handleExit);
    };
  }, []);

  // 5. Hapus draf jika pengguna memilih mulai dari awal
  const handleClearDraft = () => {
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {}
    setSavedDraft(null);
    setShowDraftNotice(false);
    setStep(1);
    setNamaKos("");
    setAlamatSearch("");
    setDetailLokasi("");
    setKelurahan("");
    setKecamatan("");
    setKabupatenKota("Bandung");
    setProvinsi("Jawa Barat");
    setKodePos("40132");
    setPatokanAlamat("");
    setTipeKamar("Kamar Standar");
    setGender("MIXED");
    setUkuranKamar("3 x 3 meter");
    setTotalKamar(5);
    setKamarKosong(5);
    setHargaPerbulan("1500000");
    setTipeKamarFacilities(["bed", "wardrobe", "desk", "bathroom-in", "ac"]);
    setExtraRoomTypes([]);
    setEnableHargaSpesial(false);
    setHargaSpesial("1350000");
    setDurasiSpesial("6 bulan");
    setEnableUangJaminan(false);
    setPersenDp(20);
    setNominalJaminan("300000");
    setEnableBiayaTambahan(false);
    setBiayaTambahanList([{ id: "fee-1", nominal: "50000", nama: "Biaya Kebersihan & Sampah" }]);
    setPhotos({
      kamarTidur: "",
      depanKamar: "",
      kamarMandi: "",
      bangunanKos: "",
      fasilitasBersama: "",
      bangunanJalan: "",
      lainnya: "",
    });
    setKriteriaPenyewa("Bisa untuk Semua");
    setKapasitasMaksimal(1);
    setBolehBawaAnak(false);
    setWajibKartuKeluarga(true);
    setBolehPasutri(false);
    setWajibBukuNikah(true);
    setWajibKtp(true);
    setBolehBawaHewan(false);
    setAksesJamMalam("Akses 24 jam");
    setJamMalamText("23:00");
    setLaranganPenyewa([
      "Dilarang merokok di dalam kamar",
      "Dilarang membawa minuman keras dan obat-obatan terlarang",
    ]);
    setBolehTerimaTamu(true);
    setPeraturanTamu(["Dilarang membawa tamu lawan jenis ke dalam kamar"]);
    setPeraturanLainnya(["Denda atas kerusakan fasilitas atau barang inventaris kos"]);
    setDeskripsiKos(
      "Kos nyaman, aman, dan tenang di lingkungan strategis dekat kampus dan pusat perbelanjaan. Bangunan bersih terawat dengan sirkulasi udara baik."
    );
    setNomorRekening("");
  };

  // Autocomplete debounce - hanya aktif saat pengguna mengetik sendiri di input
  useEffect(() => {
    if (!isUserTypingRef.current) {
      return;
    }

    if (!alamatSearch || alamatSearch.trim().length < 3) {
      const clearTimer = setTimeout(() => {
        setSearchResults([]);
        setIsSearchingGeo(false);
        setShowResults(false);
      }, 0);
      return () => clearTimeout(clearTimer);
    }

    const timer = setTimeout(async () => {
      setIsSearchingGeo(true);
      setShowResults(true);
      try {
        const res = await fetch(
          `/api/geocode?text=${encodeURIComponent(alamatSearch.trim())}`
        );
        if (res.ok) {
          const json = await res.json();
          setSearchResults(json.features || []);
        }
      } catch (e) {
        console.error("Geocode error", e);
      } finally {
        setIsSearchingGeo(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [alamatSearch]);

  // Handle location selection
  const handleSelectLocation = (item: GeoSearchFeature) => {
    isUserTypingRef.current = false;
    setShowResults(false);
    setIsSearchingGeo(false);
    setAlamatSearch(item.formatted || item.name || "");

    if (item.lat && item.lon) {
      setLat(item.lat);
      setLon(item.lon);
    }

    // Populate Section 1 Detail Lokasi
    const streetDetail = [item.street, item.housenumber ? `No. ${item.housenumber}` : ""]
      .filter(Boolean)
      .join(" ");
    setDetailLokasi(streetDetail || item.line1 || item.formatted || "");

    // Populate Section 2 Administrasi (read-only)
    if (item.village) setKelurahan(item.village);
    if (item.district) setKecamatan(item.district);
    if (item.city) setKabupatenKota(item.city);
    if (item.state) setProvinsi(item.state);
    if (item.postcode) setKodePos(item.postcode);
  };

  // Handle click on map to pick location
  const handleMapPickLocation = async (newLat: number, newLon: number) => {
    isUserTypingRef.current = false;
    setLat(newLat);
    setLon(newLon);
    setIsReverseGeocoding(true);

    try {
      const res = await fetch(`/api/geocode?lat=${newLat}&lon=${newLon}`);
      if (res.ok) {
        const json = await res.json();
        const first = json.features?.[0];
        if (first) {
          handleSelectLocation(first);
        }
      }
    } catch (err) {
      console.error("Reverse geocode on map click failed", err);
    } finally {
      setIsReverseGeocoding(false);
    }
  };

  // GPS current location
  const handleUseGPS = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation tidak didukung pada peramban ini.");
      return;
    }
    isUserTypingRef.current = false;
    setIsReverseGeocoding(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const newLat = pos.coords.latitude;
        const newLon = pos.coords.longitude;
        setLat(newLat);
        setLon(newLon);

        try {
          const res = await fetch(`/api/geocode?lat=${newLat}&lon=${newLon}`);
          if (res.ok) {
            const json = await res.json();
            const first = json.features?.[0];
            if (first) {
              handleSelectLocation(first);
            }
          }
        } catch (err) {
          console.error("Reverse geocode failed", err);
        } finally {
          setIsReverseGeocoding(false);
        }
      },
      (err) => {
        setIsReverseGeocoding(false);
        toast.error("Gagal mendapatkan lokasi GPS: " + err.message);
      },
      { timeout: 10000 }
    );
  };

  // Stepper helpers
  const incTotal = () => setTotalKamar((v) => v + 1);
  const decTotal = () =>
    setTotalKamar((v) => {
      const next = Math.max(1, v - 1);
      if (kamarKosong > next) setKamarKosong(next);
      return next;
    });

  const incKosong = () =>
    setKamarKosong((v) => Math.min(totalKamar, v + 1));
  const decKosong = () => setKamarKosong((v) => Math.max(0, v - 1));

  const kamarTerisi = Math.max(0, totalKamar - kamarKosong);

  // Toggle facility chips
  const toggleArrayItem = (
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    item: string
  ) => {
    if (list.includes(item)) {
      setList(list.filter((x) => x !== item));
    } else {
      setList([...list, item]);
    }
  };

  // Mock Photo Upload handler (converts to object URL for instant preview)
  const handlePhotoUpload = (slotKey: string, file: File | null) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPhotos((prev) => ({ ...prev, [slotKey]: url }));
  };

  // Form validations for each step
  const isStep1Valid =
    namaKos.trim().length >= 2 &&
    detailLokasi.trim().length >= 5 &&
    kabupatenKota.trim().length >= 2;

  const isStep2Valid =
    totalKamar >= 1 &&
    kamarKosong >= 0 &&
    parseInt(hargaPerbulan.replace(/\D/g, "") || "0", 10) >= 100000;

  const uploadedPhotosCount = Object.values(photos).filter(Boolean).length;
  const isStep3Valid = uploadedPhotosCount >= 1;

  const isStep4Valid = fasilitasBersama.length >= 1;

  const isStep5Valid = deskripsiKos.trim().length >= 20;

  const isAccountNumberValid =
    nomorRekening.length >= 8 &&
    nomorRekening.length <= 20 &&
    /^\d+$/.test(nomorRekening);

  const isStep6Valid =
    namaPemilik.trim().length >= 2 &&
    isAccountNumberValid &&
    namaPemilikRekening.trim().length >= 2;

  // Final submit to API
  const handleSubmitKos = async () => {
    if (!isStep6Valid || isPending) return;

    setErrorMsg(null);
    startTransition(async () => {
      try {
        const parsedMonthly = parseInt(hargaPerbulan.replace(/\D/g, "") || "0", 10);
        const parsedDeposit = enableUangJaminan
          ? parseInt(nominalJaminan.replace(/\D/g, "") || "0", 10)
          : undefined;

        // Map shared facilities to database facilities keys
        const mappedShared: string[] = [];
        if (fasilitasBersama.some((f) => f.includes("WiFi") || f.toLowerCase() === "wifi")) mappedShared.push("wifi");
        if (fasilitasBersama.some((f) => f.includes("Parkir") || f.toLowerCase() === "parking")) mappedShared.push("parking");
        if (fasilitasBersama.some((f) => f.includes("Dapur") || f.toLowerCase() === "kitchen")) mappedShared.push("kitchen");
        if (fasilitasBersama.some((f) => f.includes("Cuci") || f.includes("Jemuran") || f.toLowerCase() === "laundry")) mappedShared.push("laundry");
        if (fasilitasBersama.some((f) => f.includes("Dispenser") || f.includes("Kulkas") || f.toLowerCase() === "fridge")) mappedShared.push("fridge");
        if (fasilitasBersama.some((f) => f.includes("CCTV") || f.includes("Keamanan") || f.toLowerCase() === "cctv")) mappedShared.push("cctv");
        if (fasilitasBersama.some((f) => f.includes("24 Jam") || f.toLowerCase() === "access-24h") || peraturanKos.some((f) => f.includes("24 Jam"))) mappedShared.push("access-24h");

        // Clean unique list
        const facilities = Array.from(new Set(mappedShared));

        const fullNameKos = `Kos ${namaKos.trim().replace(/^kos\s+/i, "")}`;

        const compiledDescription = [
          deskripsiKos.trim(),
          patokanAlamat ? `Patokan: ${patokanAlamat.trim()}` : null,
          peraturanKos && peraturanKos.length > 0
            ? `Aturan & Ketentuan Kos:\n${peraturanKos.map((r) => `• ${r}`).join("\n")}`
            : null,
        ]
          .filter(Boolean)
          .join("\n\n");

        // Compile all room types
        const allRoomTypes = [
          {
            name: tipeKamar.trim() || "Kamar Standar",
            pricePerMonth: parsedMonthly,
            sizeM2: parseInt(ukuranKamar.replace(/\D/g, "") || "12", 10) || 12,
            total: totalKamar,
            available: kamarKosong,
            facilities: tipeKamarFacilities,
          },
          ...extraRoomTypes.map((rt) => ({
            name: rt.name.trim() || "Kamar Tambahan",
            pricePerMonth: parseInt(rt.hargaBulanan.replace(/\D/g, "") || "0", 10) || parsedMonthly,
            sizeM2: parseInt(rt.ukuranKamar.replace(/\D/g, "") || "12", 10) || 12,
            total: rt.totalKamar,
            available: rt.kamarKosong,
            facilities: rt.facilities,
          })),
        ];

        // Collect all facilities (shared from step 4 + room facilities from all room types)
        const allFacilitiesSet = new Set(facilities);
        allRoomTypes.forEach((rt) => {
          (rt.facilities || []).forEach((f) => allFacilitiesSet.add(f));
        });
        const finalFacilities = Array.from(allFacilitiesSet);
        const calculatedMaxRooms = allRoomTypes.reduce((sum, rt) => sum + rt.total, 0);

        const payload = {
          name: fullNameKos,
          tagline: `Hunian nyaman di ${kabupatenKota}`,
          description: compiledDescription,
          city: kabupatenKota,
          district: kecamatan || kelurahan || "Pusat",
          address: `${detailLokasi}, ${kelurahan ? `Kel. ${kelurahan}, ` : ""}${kecamatan ? `Kec. ${kecamatan}, ` : ""}${kabupatenKota}, ${provinsi} ${kodePos}`,
          postalCode: kodePos.trim().slice(0, 5) || "40132",
          latitude: lat,
          longitude: lon,
          gender,
          depositAmount: parsedDeposit,
          maxRooms: calculatedMaxRooms,
          facilities: finalFacilities.length > 0 ? finalFacilities : ["wifi", "bed"],
          roomTypes: allRoomTypes,
          images: Object.entries(photos)
            .filter(([, url]) => Boolean(url))
            .map(([key, url], idx) => ({
              url,
              storagePath: `defaults/${key}.jpg`,
              isCover: idx === 0 || key === "bangunanKos",
              altText: key,
            })),
          autoSubmitVerification: true,
        };

        const res = await fetch("/api/properties", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          throw new Error(json?.error?.message || json?.message || "Gagal mendaftarkan kos. Silakan periksa koneksi dan coba lagi.");
        }

        // Successfully created! Show success popup modal
        try {
          localStorage.removeItem(DRAFT_STORAGE_KEY);
          if (simpanRekeningUtama && nomorRekening.trim().length >= 5) {
            localStorage.setItem(
              SAVED_BANK_ACCOUNT_KEY,
              JSON.stringify({
                bank: namaBank,
                accountNumber: nomorRekening.trim(),
                accountHolder: namaPemilikRekening.trim(),
                ownerName: namaPemilik.trim(),
              })
            );
          }
        } catch {}
        setShowSuccessModal(true);
        toast.success("Properti kos berhasil didaftarkan dan dikirim untuk verifikasi!");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan kos.";
        setErrorMsg(msg);
        toast.error(msg);
      }
    });
  };

  return (
    <DashboardShell role="owner">
      <div className="mx-auto max-w-4xl pb-20">
        {/* Header Title */}
        <header className="mb-8 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Link
              href="/owner/properties"
              className="inline-flex items-center gap-1 text-xs font-medium text-nk-text-muted transition-colors hover:text-nk-text"
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" />
              {isEn ? "Back to Properties" : "Kembali ke Properti"}
            </Link>
          </div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-nk-text sm:text-[28px]">
            {isEn ? "Add New Kost Property" : "Tambah Properti Kos Baru"}
          </h1>
          <p className="text-sm text-nk-text-muted">
            {isEn
              ? "Complete 6 simple steps to publish your kost and start receiving tenant bookings."
              : "Lengkapi data kos Anda melalui 6 langkah mudah untuk mulai menerima calon penyewa."}
          </p>
        </header>

        {/* Wizard Step Navigation with @shadcn-space/stepper-03 */}
        <div className="mb-8">
          <Stepper03
            steps={STEPS.map((stepItem) => ({
              title: isEn ? stepItem.labelEn : stepItem.labelId,
              icon: stepItem.icon,
            }))}
            activeStep={step - 1}
            onStepChange={(idx) => {
              // Owner can return to review or edit previously visited steps
              if (idx + 1 <= step) {
                setStep(idx + 1);
              }
            }}
            canNavigateStep={(idx) => idx + 1 <= step}
            showContent={false}
            showNavigation={false}
          />
        </div>

        {/* Banner Pemulihan Draf */}
        {showDraftNotice && savedDraft && (
          <div className="mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-xl border border-nk-accent/20 bg-nk-warm p-4 text-xs text-nk-text shadow-sm">
            <div className="flex items-center gap-2.5">
              <div className="flex size-7 items-center justify-center rounded-lg bg-nk-accent/10 text-nk-accent shrink-0">
                <Sparkles className="size-4" />
              </div>
              <div>
                <p className="font-semibold text-nk-accent">Ditemukan Draf Tersimpan</p>
                <p className="text-nk-text-muted">
                  Ada progres kos &ldquo;{savedDraft.namaKos?.trim() || "Kos Baru"}&rdquo; di Langkah {savedDraft.step || 1}. Apakah Anda ingin melanjutkan draf ini atau memulai pendaftaran baru dari awal?
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={handleClearDraft}
                className="rounded-lg border border-nk-border bg-nk-surface px-3 py-1.5 font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
              >
                Mulai dari Awal
              </button>
              <button
                type="button"
                onClick={() => {
                  applyDraft(savedDraft);
                  setShowDraftNotice(false);
                }}
                className="rounded-lg bg-nk-accent px-3 py-1.5 font-medium text-white hover:opacity-90 transition-opacity cursor-pointer"
              >
                Lanjutkan Draf (Langkah {savedDraft.step || 1})
              </button>
            </div>
          </div>
        )}

        {/* Error Alert if any */}
        {errorMsg && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="size-4" />
            <AlertDescription>{errorMsg}</AlertDescription>
          </Alert>
        )}

        {/* ========================================================= */}
        {/* STEP 1: DATA KOS */}
        {/* ========================================================= */}
        {step === 1 && (
          <div className="space-y-8 rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 sm:p-8 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-nk-text">
                {isEn ? "1. Property Identity & Location" : "1. Data Kos"}
              </h2>
              <p className="mt-1 text-sm text-nk-text-muted">
                Tentukan nama dan lokasi persis kos agar calon penghuni dapat menemukan kos Anda dengan mudah.
              </p>
            </div>

            {/* Nama Kos */}
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-nk-text">
                Nama Kos <span className="text-rose-500">*</span>
              </label>
              <div className="flex items-center rounded-lg border border-nk-border bg-nk-bg focus-within:border-nk-accent focus-within:ring-1 focus-within:ring-nk-accent overflow-hidden transition-all">
                <span className="flex select-none items-center bg-nk-warm px-4 py-3 text-sm font-semibold text-nk-text border-r border-nk-border">
                  Kos
                </span>
                <input
                  type="text"
                  required
                  value={namaKos}
                  onChange={(e) => setNamaKos(e.target.value)}
                  placeholder="Contoh: Griya Melati Asri"
                  className="flex-1 bg-transparent px-4 py-2.5 text-sm text-nk-text placeholder:text-nk-text-muted/60 focus:outline-none"
                />
              </div>
              <p className="text-xs text-nk-text-muted">
                Tulis nama kos tanpa menyertakan kata &quot;Kos&quot; dan lokasi/daerah. Awalan &quot;Kos&quot; otomatis ditambahkan oleh sistem.
              </p>
            </div>

            {/* Peta Interaktif & Pencarian Alamat Kos */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-nk-text">
                  Titik Pin Lokasi Kos <span className="text-rose-500">*</span>
                </label>
                <span className="text-xs text-nk-text-muted">
                  Koordinat: {lat.toFixed(5)}, {lon.toFixed(5)}
                </span>
              </div>

              {/* Map Container with Floating Search on Top & Target GPS at Bottom-Right */}
              <div className="relative isolate z-0 h-80 sm:h-96 w-full overflow-hidden rounded-xl border border-nk-border bg-nk-warm shadow-sm">
                {/* 1. Leaflet Interactive Clickable Map */}
                <InteractiveMapPicker
                  lat={lat}
                  lon={lon}
                  onChangeLocation={handleMapPickLocation}
                />

                {/* 2. Floating Search Bar riding on top of the map */}
                <div className="absolute top-3.5 inset-x-3.5 sm:top-4 sm:inset-x-4 z-[1000]">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 z-10 size-4 -translate-y-1/2 text-nk-text-muted" />
                    <input
                      type="text"
                      value={alamatSearch}
                      onChange={(e) => {
                        isUserTypingRef.current = true;
                        setAlamatSearch(e.target.value);
                      }}
                      onFocus={() => {
                        if (searchResults.length > 0) setShowResults(true);
                      }}
                      placeholder="Cari jalan, perumahan, kampus, atau nama kos..."
                      className="h-11 w-full rounded-lg border border-nk-border bg-nk-surface/95 pl-10 pr-10 text-sm text-nk-text placeholder:text-nk-text-muted shadow-md backdrop-blur-sm transition-all focus:border-nk-accent focus:bg-nk-surface focus:outline-none"
                    />

                    {/* Reset Button (X inside circle, only appears when text exists) */}
                    {alamatSearch.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          isUserTypingRef.current = false;
                          setAlamatSearch("");
                          setSearchResults([]);
                          setShowResults(false);
                          setIsSearchingGeo(false);
                        }}
                        title="Hapus pencarian"
                        className="absolute right-3 top-1/2 -translate-y-1/2 z-10 grid size-6 place-items-center rounded-full text-nk-text-muted hover:bg-nk-warm hover:text-nk-text transition-colors cursor-pointer"
                        aria-label="Hapus teks pencarian"
                      >
                        <XCircle className="size-4" />
                      </button>
                    )}

                    {/* Autocomplete Dropdown with Skeleton Screen */}
                    {showResults && (isSearchingGeo || searchResults.length > 0) && (
                      <div className="absolute left-0 right-0 top-full mt-1.5 max-h-56 overflow-y-auto rounded-lg border border-nk-border bg-nk-surface py-1 shadow-xl z-[1010]">
                        {isSearchingGeo ? (
                          <div className="space-y-1 p-1">
                            {[1, 2, 3].map((idx) => (
                              <div
                                key={idx}
                                className="relative overflow-hidden flex items-start gap-2.5 px-3 py-2.5 rounded-md"
                              >
                                <div className="mt-0.5 size-3.5 shrink-0 rounded-full bg-stone-200 animate-pulse" />
                                <div className="flex-1 space-y-1.5 py-0.5">
                                  <div className="h-3 w-2/5 rounded bg-stone-200 animate-pulse" />
                                  <div className="h-2.5 w-4/5 rounded bg-stone-200/70 animate-pulse" />
                                </div>
                                <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/80 to-transparent pointer-events-none" />
                              </div>
                            ))}
                          </div>
                        ) : searchResults.length > 0 ? (
                          searchResults.map((item, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleSelectLocation(item)}
                              className="flex w-full items-start gap-2.5 px-4 py-2.5 text-left text-xs transition-colors hover:bg-nk-warm cursor-pointer"
                            >
                              <MapPin className="mt-0.5 size-3.5 shrink-0 text-nk-accent" />
                              <div>
                                <p className="font-medium text-nk-text">{item.name}</p>
                                <p className="text-nk-text-muted line-clamp-1">{item.formatted}</p>
                              </div>
                            </button>
                          ))
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. Floating Target GPS Button at Bottom-Right */}
                <button
                  type="button"
                  onClick={handleUseGPS}
                  title="Gunakan Lokasi Saya Saat Ini (GPS)"
                  className="absolute bottom-4 right-4 z-[1000] grid size-10 place-items-center rounded-lg border border-nk-border bg-nk-surface text-nk-text shadow-md hover:bg-nk-warm hover:text-nk-accent active:scale-95 transition-all cursor-pointer"
                  aria-label="Gunakan lokasi saya saat ini"
                >
                  <LocateFixed className="size-5 text-nk-accent" />
                </button>
              </div>
            </div>

            {/* Detail Lokasi Jalan & Wilayah Administrasi (Satu Wadah Terpadu) */}
            {/* 1. Detail Lokasi Jalan / RT / RW */}
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-nk-text">
                Detail Lokasi Jalan / RT / RW <span className="text-rose-500">*</span>
              </label>

              {isReverseGeocoding ? (
                <div className="relative h-[72px] w-full overflow-hidden rounded-lg border border-nk-border bg-nk-surface p-3.5 space-y-2">
                  <div className="h-3.5 w-3/4 rounded bg-stone-200 animate-pulse" />
                  <div className="h-3 w-1/2 rounded bg-stone-200/70 animate-pulse" />
                  <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/80 to-transparent pointer-events-none" />
                </div>
              ) : (
                <textarea
                  rows={2}
                  required
                  value={detailLokasi}
                  onChange={(e) => setDetailLokasi(e.target.value)}
                  placeholder="Contoh: Jl. Dago Asri No. 12B, RT 03 / RW 07"
                  className="rounded-lg border border-nk-border bg-nk-bg p-3 text-sm text-nk-text placeholder:text-nk-text-muted/60 focus:border-nk-accent focus:outline-none"
                />
              )}
              <p className="text-xs text-nk-text-muted">
                Periksa dan lengkapi alamat dengan nama jalan & nomor rumah (jika ada) serta RT/RW.
              </p>
            </div>

            {/* 2. Wilayah Administrasi (Otomatis dari Peta) */}
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-nk-text">
                Wilayah Administrasi (Otomatis dari Peta)
              </label>

              {isReverseGeocoding ? (
                <div className="relative h-11 w-full overflow-hidden rounded-lg border border-nk-border bg-nk-surface px-3.5 flex items-center gap-3">
                  <div className="size-4 shrink-0 rounded-full bg-stone-200 animate-pulse" />
                  <div className="h-3.5 w-4/5 rounded bg-stone-200 animate-pulse" />
                  <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/80 to-transparent pointer-events-none" />
                </div>
              ) : (
                <div className="relative flex items-center">
                  <MapPin className="pointer-events-none absolute left-3.5 size-4 text-nk-accent" />
                  <input
                    type="text"
                    readOnly
                    value={
                      displayWilayah ||
                      "Pilih titik lokasi pada peta di atas untuk memuat wilayah administrasi"
                    }
                    className="h-11 w-full rounded-lg border border-nk-border bg-nk-bg pl-10 pr-4 text-sm text-nk-text cursor-default select-all focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Patokan Alamat (Opsional) */}
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-nk-text">
                Patokan Alamat (Opsional)
              </label>
              <input
                type="text"
                value={patokanAlamat}
                onChange={(e) => setPatokanAlamat(e.target.value)}
                placeholder="Contoh: Masuk gang samping Indomaret, rumah pagar hitam"
                className="h-11 rounded-lg border border-nk-border bg-nk-bg px-4 text-sm text-nk-text placeholder:text-nk-text-muted focus:border-nk-accent focus:outline-none"
              />
              <p className="text-xs text-nk-text-muted italic">
                (jika rumah tidak punya nomor/nama jalan wajib tulis &quot;tidak ada no. rumah / nama jalan&quot;)
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex justify-end pt-4">
              <button
                type="button"
                disabled={!isStep1Valid}
                onClick={() => setStep(2)}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-nk-accent px-6 text-sm font-medium text-nk-text-inverse transition-all hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isEn ? "Continue to Rooms & Pricing" : "Lanjutkan ke Kamar Kos"}
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* STEP 2: KAMAR KOS */}
        {/* ========================================================= */}
        {step === 2 && (
          <div className="space-y-8 rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 sm:p-8 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-nk-text">
                {isEn ? "2. Room Types & Monthly Rent" : "2. Kamar Kos & Tarif Sewa"}
              </h2>
              <p className="mt-1 text-sm text-nk-text-muted">
                Atur jenis penyewa, kapasitas jumlah kamar, serta skema harga sewa bulanan.
              </p>
            </div>

            {/* Nama Tipe Kamar */}
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-nk-text">
                Nama Tipe Kamar (Opsional)
              </label>
              <input
                type="text"
                value={tipeKamar}
                onChange={(e) => setTipeKamar(e.target.value)}
                placeholder="Contoh: Kamar Standar, Kamar Deluxe AC"
                className="h-11 rounded-lg border border-nk-border bg-nk-bg px-4 text-sm text-nk-text placeholder:text-nk-text-muted focus:border-nk-accent focus:outline-none"
              />
            </div>

            {/* Penyewa Diperbolehkan */}
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-nk-text">
                Penyewa Diperbolehkan <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { value: "MALE", label: "Laki-laki (Putra)" },
                  { value: "FEMALE", label: "Perempuan (Putri)" },
                  { value: "MIXED", label: "Campur" },
                ].map((g) => (
                  <button
                    key={g.value}
                    type="button"
                    onClick={() => setGender(g.value as "MALE" | "FEMALE" | "MIXED")}
                    className={`h-11 rounded-lg border text-sm font-medium transition-all ${
                      gender === g.value
                        ? "border-nk-accent bg-nk-accent text-nk-text-inverse shadow-sm"
                        : "border-nk-border bg-nk-surface text-nk-text hover:bg-nk-warm"
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Ukuran Kamar */}
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-nk-text">
                Ukuran Kamar <span className="text-rose-500">*</span>
              </label>
              <Select
                value={ukuranKamar}
                onValueChange={(v) => v && setUkuranKamar(v)}
                items={ROOM_SIZE_OPTIONS}
              >
                <SelectTrigger className="h-11 w-full bg-nk-surface">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROOM_SIZE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Total Kamar, Kamar Kosong & Auto Terisi */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Total Kamar Stepper */}
              <div className="flex flex-col gap-2 rounded-lg border border-nk-border bg-nk-surface p-4">
                <span className="text-xs font-medium text-nk-text">Total Kamar</span>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={decTotal}
                    className="flex size-9 items-center justify-center rounded-lg border border-nk-border bg-nk-warm text-nk-text hover:bg-nk-border/60 transition-colors"
                  >
                    <Minus className="size-4" />
                  </button>
                  <span className="text-lg font-bold text-nk-text">{totalKamar}</span>
                  <button
                    type="button"
                    onClick={incTotal}
                    className="flex size-9 items-center justify-center rounded-lg border border-nk-border bg-nk-warm text-nk-text hover:bg-nk-border/60 transition-colors"
                  >
                    <Plus className="size-4" />
                  </button>
                </div>
              </div>

              {/* Kamar Kosong Stepper */}
              <div className="flex flex-col gap-2 rounded-lg border border-nk-border bg-nk-surface p-4">
                <span className="text-xs font-medium text-nk-text">Kamar Kosong</span>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={decKosong}
                    className="flex size-9 items-center justify-center rounded-lg border border-nk-border bg-nk-warm text-nk-text hover:bg-nk-border/60 transition-colors"
                  >
                    <Minus className="size-4" />
                  </button>
                  <span className="text-lg font-bold text-nk-text">{kamarKosong}</span>
                  <button
                    type="button"
                    onClick={incKosong}
                    className="flex size-9 items-center justify-center rounded-lg border border-nk-border bg-nk-warm text-nk-text hover:bg-nk-border/60 transition-colors"
                  >
                    <Plus className="size-4" />
                  </button>
                </div>
              </div>

              {/* Sudah Terisi Auto-calculated */}
              <div className="flex flex-col justify-center gap-1 rounded-lg border border-nk-border bg-nk-warm/60 p-4 text-center">
                <span className="text-xs text-nk-text-muted">Sudah Terisi</span>
                <span className="text-lg font-bold text-nk-accent">
                  {kamarTerisi} Kamar
                </span>
              </div>
            </div>

            {/* Harga Sewa Perbulan */}
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-nk-text">
                Harga Sewa Perbulan <span className="text-rose-500">*</span>
              </label>
              <div className="flex items-center rounded-lg border border-nk-border bg-nk-bg focus-within:border-nk-accent focus-within:ring-1 focus-within:ring-nk-accent overflow-hidden transition-all">
                <span className="flex select-none items-center bg-nk-warm px-4 py-3 text-sm font-semibold text-nk-text border-r border-nk-border">
                  Rp
                </span>
                <input
                  type="text"
                  required
                  value={
                    hargaPerbulan
                      ? parseInt(hargaPerbulan.replace(/\D/g, "") || "0", 10).toLocaleString("id-ID")
                      : ""
                  }
                  onChange={(e) => {
                    const raw = e.target.value.replace(/\D/g, "");
                    setHargaPerbulan(raw);
                  }}
                  placeholder="1.500.000"
                  className="flex-1 bg-transparent px-4 py-2.5 text-sm text-nk-text placeholder:text-nk-text-muted/60 focus:outline-none"
                />
                <span className="select-none px-4 text-xs text-nk-text-muted">/ bulan</span>
              </div>
            </div>

            {/* Fasilitas Kamar Khusus Tipe Utama */}
            <div className="flex flex-col gap-2.5 rounded-xl border border-nk-border bg-stone-50/50 p-4 sm:p-5">
              <div>
                <label className="text-sm font-semibold text-nk-text">
                  Fasilitas Kamar (Spesifik Tipe Ini)
                </label>
                <p className="text-xs text-nk-text-muted mt-0.5">
                  Pilih fasilitas yang tersedia langsung di dalam kamar tipe ini.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                {ROOM_FACILITY_OPTIONS.map((item) => {
                  const checked = tipeKamarFacilities.includes(item.key);
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggleRoomFacility(item.key)}
                      className={`flex items-center gap-2.5 rounded-lg border p-3 text-left text-xs font-medium transition-all cursor-pointer ${
                        checked
                          ? "border-nk-accent bg-white text-nk-text shadow-sm ring-1 ring-nk-accent/40"
                          : "border-nk-border bg-white text-nk-text hover:border-nk-accent/40 hover:bg-stone-50"
                      }`}
                    >
                      <Icon
                        className={`size-4 shrink-0 transition-colors ${
                          checked ? "text-nk-accent" : "text-nk-text-muted"
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Daftar Tipe Kamar Tambahan (Multi-Room-Type) */}
            {extraRoomTypes.length > 0 && (
              <div className="space-y-4 pt-2">
                <div className="border-b border-nk-border pb-2">
                  <h3 className="text-sm font-semibold text-nk-text">
                    Tipe Kamar Tambahan
                  </h3>
                  <p className="text-xs text-nk-text-muted">
                    Kos Anda memiliki varian tipe kamar lain dengan harga atau fasilitas berbeda.
                  </p>
                </div>

                {extraRoomTypes.map((extraRt, idx) => (
                  <div
                    key={extraRt.id}
                    className="space-y-4 rounded-xl border border-nk-border bg-white p-5 shadow-sm"
                  >
                    <div className="flex items-center justify-between border-b border-nk-border/70 pb-3">
                      <span className="text-sm font-semibold text-nk-text">
                        Tipe Kamar #{idx + 2}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeExtraRoomType(extraRt.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 hover:text-rose-700"
                      >
                        <Trash2 className="size-3.5" />
                        Hapus Tipe Ini
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Nama Tipe Kamar */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-medium text-nk-text">
                          Nama Tipe Kamar
                        </label>
                        <input
                          type="text"
                          value={extraRt.name}
                          onChange={(e) =>
                            updateExtraRoomType(extraRt.id, { name: e.target.value })
                          }
                          placeholder="Contoh: Kamar Deluxe AC"
                          className="h-10 rounded-lg border border-nk-border bg-nk-bg px-3 text-xs text-nk-text focus:border-nk-accent focus:outline-none"
                        />
                      </div>

                      {/* Ukuran Kamar */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-medium text-nk-text">
                          Ukuran Kamar
                        </label>
                        <Select
                          value={extraRt.ukuranKamar}
                          onValueChange={(v) =>
                            v && updateExtraRoomType(extraRt.id, { ukuranKamar: v })
                          }
                          items={ROOM_SIZE_OPTIONS}
                        >
                          <SelectTrigger className="h-10 w-full bg-nk-surface text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {ROOM_SIZE_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Total Kamar */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-medium text-nk-text">
                          Total Unit Kamar
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={extraRt.totalKamar}
                          onChange={(e) => {
                            const val = Math.max(1, parseInt(e.target.value || "1", 10));
                            updateExtraRoomType(extraRt.id, {
                              totalKamar: val,
                              kamarKosong: Math.min(val, extraRt.kamarKosong),
                            });
                          }}
                          className="h-10 rounded-lg border border-nk-border bg-nk-bg px-3 text-xs text-nk-text focus:border-nk-accent focus:outline-none"
                        />
                      </div>

                      {/* Kamar Kosong */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-medium text-nk-text">
                          Unit Kosong (Tersedia)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={extraRt.totalKamar}
                          value={extraRt.kamarKosong}
                          onChange={(e) => {
                            const val = Math.max(
                              0,
                              Math.min(extraRt.totalKamar, parseInt(e.target.value || "0", 10))
                            );
                            updateExtraRoomType(extraRt.id, { kamarKosong: val });
                          }}
                          className="h-10 rounded-lg border border-nk-border bg-nk-bg px-3 text-xs text-nk-text focus:border-nk-accent focus:outline-none"
                        />
                      </div>

                      {/* Harga Sewa Bulanan */}
                      <div className="sm:col-span-2 flex flex-col gap-1.5">
                        <label className="text-xs font-medium text-nk-text">
                          Harga Sewa Bulanan
                        </label>
                        <div className="flex items-center rounded-lg border border-nk-border bg-nk-bg overflow-hidden">
                          <span className="bg-nk-warm px-3 py-2 text-xs font-semibold text-nk-text border-r border-nk-border">
                            Rp
                          </span>
                          <input
                            type="text"
                            value={
                              extraRt.hargaBulanan
                                ? parseInt(
                                    extraRt.hargaBulanan.replace(/\D/g, "") || "0",
                                    10
                                  ).toLocaleString("id-ID")
                                : ""
                            }
                            onChange={(e) =>
                              updateExtraRoomType(extraRt.id, {
                                hargaBulanan: e.target.value.replace(/\D/g, ""),
                              })
                            }
                            placeholder="1.800.000"
                            className="flex-1 bg-transparent px-3 py-2 text-xs text-nk-text focus:outline-none"
                          />
                          <span className="px-3 text-xs text-nk-text-muted">/ bulan</span>
                        </div>
                      </div>
                    </div>

                    {/* Fasilitas Kamar Tipe Tambahan Ini */}
                    <div className="space-y-2 pt-2 border-t border-nk-border/60">
                      <span className="text-xs font-medium text-nk-text">
                        Fasilitas Kamar Tipe #{idx + 2}
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {ROOM_FACILITY_OPTIONS.map((item) => {
                          const checked = extraRt.facilities.includes(item.key);
                          const Icon = item.icon;
                          return (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => toggleExtraRoomFacility(extraRt.id, item.key)}
                              className={`flex items-center gap-2 rounded-lg border p-2.5 text-left text-xs font-medium transition-all cursor-pointer ${
                                checked
                                  ? "border-nk-accent bg-white text-nk-text shadow-sm ring-1 ring-nk-accent/40"
                                  : "border-nk-border bg-white text-nk-text hover:border-nk-accent/40 hover:bg-stone-50"
                              }`}
                            >
                              <Icon
                                className={`size-3.5 shrink-0 transition-colors ${
                                  checked ? "text-nk-accent" : "text-nk-text-muted"
                                }`}
                              />
                              <span className="truncate">{item.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Tombol Tambah Tipe Kamar Lain */}
            <div className="pt-1">
              <button
                type="button"
                onClick={addExtraRoomType}
                className="inline-flex items-center gap-2 rounded-lg border border-dashed border-nk-accent bg-nk-warm/40 px-4 py-2.5 text-xs font-semibold text-nk-accent hover:bg-nk-warm transition-colors cursor-pointer"
              >
                <Plus className="size-4" />
                + Tambah Tipe Kamar Lain
              </button>
            </div>

            {/* 3 Checkboxes under "Apakah Anda ingin:" */}
            <div className="space-y-4 rounded-xl border border-nk-border bg-nk-warm/40 p-5">
              <h3 className="text-sm font-semibold text-nk-text">
                Apakah Anda ingin:
              </h3>

              {/* 1. Harga Spesial Durasi Lama */}
              <div className="rounded-lg border border-nk-border bg-nk-surface p-4">
                <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-nk-text">
                  <input
                    type="checkbox"
                    checked={enableHargaSpesial}
                    onChange={(e) => setEnableHargaSpesial(e.target.checked)}
                    className="size-4 accent-[#3A2618]"
                  />
                  <span>Harga spesial durasi lama</span>
                </label>
                <AnimatePresence initial={false}>
                  {enableHargaSpesial && (
                    <motion.div
                      key="anim-harga-spesial"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.25, ease: "easeInOut" }}
                      className="overflow-hidden"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
                        <div className="flex flex-col gap-1">
                          <span className="text-xs text-nk-text-muted">Nominal Harga Spesial</span>
                          <div className="flex items-center rounded-md border border-nk-border bg-nk-bg overflow-hidden">
                            <span className="bg-nk-warm px-3 py-2 text-xs font-medium text-nk-text border-r border-nk-border">
                              Rp
                            </span>
                            <input
                              type="text"
                              value={parseInt(hargaSpesial.replace(/\D/g, "") || "0", 10).toLocaleString("id-ID")}
                              onChange={(e) => setHargaSpesial(e.target.value.replace(/\D/g, ""))}
                              className="flex-1 bg-transparent px-3 py-1.5 text-xs text-nk-text focus:outline-none"
                            />
                          </div>
                        </div>
                        <div className="flex flex-col gap-1">
                          <span className="text-xs text-nk-text-muted">Minimal Durasi</span>
                          <Select
                            value={durasiSpesial}
                            onValueChange={(v) => v && setDurasiSpesial(v)}
                            items={SPECIAL_DURATION_OPTIONS}
                          >
                            <SelectTrigger className="h-9 w-full bg-nk-surface text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {SPECIAL_DURATION_OPTIONS.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* 2. Uang Jaminan (Deposit) */}
              <div className="rounded-lg border border-nk-border bg-nk-surface p-4">
                <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-nk-text">
                  <input
                    type="checkbox"
                    checked={enableUangJaminan}
                    onChange={(e) => setEnableUangJaminan(e.target.checked)}
                    className="size-4 accent-[#3A2618]"
                  />
                  <span>Uang jaminan (Deposit / DP)</span>
                </label>
                <AnimatePresence initial={false}>
                  {enableUangJaminan && (
                    <motion.div
                      key="anim-uang-jaminan"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.25, ease: "easeInOut" }}
                      className="overflow-hidden"
                    >
                      <div className="space-y-3 pt-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-nk-text-muted">Persentase DP:</span>
                          {[10, 20, 30, 40, 50].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => {
                                setPersenDp(pct);
                                const monthly = parseInt(hargaPerbulan.replace(/\D/g, "") || "0", 10);
                                const calculated = Math.round((monthly * pct) / 100);
                                setNominalJaminan(String(calculated));
                              }}
                              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                                persenDp === pct
                                  ? "bg-nk-accent text-white"
                                  : "bg-nk-warm text-nk-text hover:bg-nk-border/60"
                              }`}
                            >
                              {pct}%
                            </button>
                          ))}
                        </div>
                        <div className="flex flex-col gap-1">
                          <span className="text-xs text-nk-text-muted">Nominal Uang Jaminan</span>
                          <div className="flex items-center rounded-md border border-nk-border bg-nk-bg overflow-hidden max-w-xs">
                            <span className="bg-nk-warm px-3 py-2 text-xs font-medium text-nk-text border-r border-nk-border">
                              Rp
                            </span>
                            <input
                              type="text"
                              value={parseInt(nominalJaminan.replace(/\D/g, "") || "0", 10).toLocaleString("id-ID")}
                              onChange={(e) => setNominalJaminan(e.target.value.replace(/\D/g, ""))}
                              className="flex-1 bg-transparent px-3 py-1.5 text-xs text-nk-text focus:outline-none"
                            />
                          </div>
                          <p className="text-[11px] text-nk-text-muted">
                            Uang jaminan deposit ini akan disimpan dan dikembalikan kepada penyewa setelah masa sewa berakhir jika tidak ada kerusakan.
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* 3. Biaya Tambahan */}
              <div className="rounded-lg border border-nk-border bg-nk-surface p-4">
                <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-nk-text">
                  <input
                    type="checkbox"
                    checked={enableBiayaTambahan}
                    onChange={(e) => setEnableBiayaTambahan(e.target.checked)}
                    className="size-4 accent-[#3A2618]"
                  />
                  <span>Biaya tambahan</span>
                </label>
                <AnimatePresence initial={false}>
                  {enableBiayaTambahan && (
                    <motion.div
                      key="anim-biaya-tambahan"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.25, ease: "easeInOut" }}
                      className="overflow-hidden"
                    >
                      <div className="space-y-2 pt-3">
                        {biayaTambahanList.map((row, idx) => (
                          <div key={row.id} className="flex items-center gap-2">
                            <div className="flex w-36 items-center rounded-md border border-nk-border bg-nk-bg overflow-hidden">
                              <span className="bg-nk-warm px-2 py-1.5 text-xs font-medium text-nk-text border-r border-nk-border">
                                Rp
                              </span>
                              <input
                                type="text"
                                value={parseInt(row.nominal.replace(/\D/g, "") || "0", 10).toLocaleString("id-ID")}
                                onChange={(e) => {
                                  const val = e.target.value.replace(/\D/g, "");
                                  setBiayaTambahanList((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, nominal: val } : item))
                                  );
                                }}
                                className="w-full bg-transparent px-2 py-1.5 text-xs text-nk-text focus:outline-none"
                              />
                            </div>
                            <input
                              type="text"
                              value={row.nama}
                              onChange={(e) => {
                                const val = e.target.value;
                                setBiayaTambahanList((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, nama: val } : item))
                                );
                              }}
                              placeholder="Nama biaya (cth: Listrik / Parkir Mobil)"
                              className="flex-1 h-9 rounded-md border border-nk-border bg-nk-surface px-3 text-xs text-nk-text focus:outline-none"
                            />
                            {biayaTambahanList.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setBiayaTambahanList((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="p-1 text-rose-500 hover:opacity-80"
                              >
                                <Trash2 className="size-4" />
                              </button>
                            )}
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            setBiayaTambahanList((prev) => [
                              ...prev,
                              { id: `fee-${Date.now()}`, nominal: "50000", nama: "" },
                            ])
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-nk-accent hover:underline pt-1 cursor-pointer"
                        >
                          <Plus className="size-3.5" />
                          Tambah Biaya Lainnya
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-nk-border bg-nk-surface px-5 text-sm font-medium text-nk-text hover:bg-nk-warm transition-colors"
              >
                <ChevronLeft className="size-4" />
                Kembali
              </button>
              <button
                type="button"
                disabled={!isStep2Valid}
                onClick={() => setStep(3)}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-nk-accent px-6 text-sm font-medium text-nk-text-inverse transition-all hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Lanjutkan ke Foto Kos
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* STEP 3: FOTO KOS */}
        {/* ========================================================= */}
        {step === 3 && (
          <div className="space-y-8 rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 sm:p-8 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-nk-text">
                {isEn ? "3. Property Photos" : "3. Foto Properti Kos"}
              </h2>
              <p className="mt-1 text-sm text-nk-text-muted">
                Unggah foto properti kos yang jelas dan terang untuk menarik minat calon penyewa (minimal 1 foto kamar).
              </p>
            </div>

            {/* 7 Foto Upload Slots dengan Ikon Khusus */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-nk-text">
                  Foto Properti Kos <span className="text-rose-500">*</span>
                </label>
                <span className="text-xs text-nk-text-muted">
                  {uploadedPhotosCount} dari {PHOTO_SLOTS.length} slot terisi
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {PHOTO_SLOTS.map((slot) => {
                  const preview = photos[slot.key];
                  const SlotIcon = slot.icon;
                  return (
                    <div
                      key={slot.key}
                      className="group relative flex flex-col items-center justify-center rounded-xl border border-dashed border-nk-border bg-nk-warm/50 p-3 text-center transition-all hover:border-nk-accent aspect-square overflow-hidden"
                    >
                      {preview ? (
                        <>
                          <Image
                            src={preview}
                            alt={slot.label}
                            fill
                            className="object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setPhotos((prev) => ({ ...prev, [slot.key]: "" }))
                            }
                            className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-full bg-rose-600 text-white shadow-sm hover:bg-rose-700 transition-colors"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                          <div className="absolute inset-x-0 bottom-0 bg-black/60 py-1 px-2 text-[10px] text-white truncate">
                            {slot.label}
                          </div>
                        </>
                      ) : (
                        <label className="flex flex-col items-center justify-center size-full cursor-pointer p-2">
                          <div className="flex size-11 items-center justify-center rounded-full bg-nk-surface text-nk-accent shadow-sm group-hover:scale-110 group-hover:bg-nk-accent group-hover:text-white transition-all">
                            <SlotIcon className="size-5" />
                          </div>
                          <span className="mt-2 text-xs font-medium text-nk-text text-center line-clamp-2">
                            {slot.label}
                          </span>
                          <span className="mt-0.5 text-[10px] text-nk-text-muted">
                            {slot.required ? "(Wajib)" : "(Opsional)"}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handlePhotoUpload(slot.key, e.target.files?.[0] || null)
                            }
                          />
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>
              {!isStep3Valid && (
                <p className="text-xs text-rose-500 pt-1">
                  * Unggah minimal 1 foto kamar untuk dapat melanjutkan ke langkah berikutnya.
                </p>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-nk-border bg-nk-surface px-5 text-sm font-medium text-nk-text hover:bg-nk-warm transition-colors"
              >
                <ChevronLeft className="size-4" />
                Kembali
              </button>
              <button
                type="button"
                disabled={!isStep3Valid}
                onClick={() => setStep(4)}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-nk-accent px-6 text-sm font-medium text-nk-text-inverse transition-all hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Lanjutkan ke Fasilitas Kos
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* STEP 4: FASILITAS KOS */}
        {/* ========================================================= */}
        {step === 4 && (
          <div className="space-y-8 rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 sm:p-8 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-nk-text">
                {isEn ? "4. Shared Facilities" : "4. Fasilitas Bersama Gedung"}
              </h2>
              <p className="mt-1 text-sm text-nk-text-muted">
                Pilih fasilitas umum dan fasilitas bersama yang dapat digunakan oleh seluruh penghuni kos (Fasilitas kamar spesifik telah diatur di Langkah 2).
              </p>
            </div>

            <div className="space-y-6">
              {/* Fasilitas Bersama Utama */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-nk-text">
                      Fasilitas Bersama Utama
                    </h3>
                    <p className="text-xs text-nk-text-muted">
                      Fasilitas penting gedung kos (WiFi, parkir, dapur bersama, CCTV, akses gerbang, dll.)
                    </p>
                  </div>
                  <span className="rounded-full bg-nk-warm px-2.5 py-0.5 text-xs font-semibold text-nk-text">
                    {fasilitasBersama.length} dipilih
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {FASILITAS_BERSAMA_UTAMA.map((item) => {
                    const checked = fasilitasBersama.includes(item.label);
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() =>
                          toggleArrayItem(fasilitasBersama, setFasilitasBersama, item.label)
                        }
                        className={`flex items-center gap-2.5 rounded-lg border p-3 text-left text-xs font-medium transition-all cursor-pointer ${
                          checked
                            ? "border-nk-accent bg-white text-nk-text shadow-sm ring-1 ring-nk-accent/40"
                            : "border-nk-border bg-white text-nk-text hover:border-nk-accent/40 hover:bg-stone-50"
                        }`}
                      >
                        <Icon
                          className={`size-4 shrink-0 transition-colors ${
                            checked ? "text-nk-accent" : "text-nk-text-muted"
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Fasilitas Tambahan Gedung */}
              <div className="space-y-3 pt-4 border-t border-nk-border/60">
                <div>
                  <h3 className="text-sm font-semibold text-nk-text">
                    Fasilitas Tambahan Lingkungan Gedung (Opsional)
                  </h3>
                  <p className="text-xs text-nk-text-muted">
                    Kenyamanan ekstra di area umum properti Anda
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {FASILITAS_BERSAMA_TAMBAHAN.map((item) => {
                    const checked = fasilitasBersama.includes(item.label);
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() =>
                          toggleArrayItem(fasilitasBersama, setFasilitasBersama, item.label)
                        }
                        className={`flex items-center gap-2.5 rounded-lg border p-3 text-left text-xs font-medium transition-all cursor-pointer ${
                          checked
                            ? "border-nk-accent bg-white text-nk-text shadow-sm ring-1 ring-nk-accent/40"
                            : "border-nk-border bg-white text-nk-text hover:border-nk-accent/40 hover:bg-stone-50"
                        }`}
                      >
                        <Icon
                          className={`size-4 shrink-0 transition-colors ${
                            checked ? "text-nk-accent" : "text-nk-text-muted"
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-nk-border bg-nk-surface px-5 text-sm font-medium text-nk-text hover:bg-nk-warm transition-colors"
              >
                <ChevronLeft className="size-4" />
                Kembali
              </button>
              <button
                type="button"
                disabled={!isStep4Valid}
                onClick={() => setStep(5)}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-nk-accent px-6 text-sm font-medium text-nk-text-inverse transition-all hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Lanjutkan ke Peraturan Kos
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* STEP 5: PERATURAN & DESKRIPSI KOS */}
        {/* ========================================================= */}
        {step === 5 && (
          <div className="space-y-8 rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 sm:p-8 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-nk-text">
                {isEn ? "5. House Rules & Description" : "5. Peraturan & Deskripsi Kos"}
              </h2>
              <p className="mt-1 text-sm text-nk-text-muted">
                Atur kriteria calon penyewa, tata tertib kos, dan tuliskan deskripsi lengkap mengenai kos Anda.
              </p>
            </div>

            {/* Akordion Besar: Peraturan Kos (Opsional) */}
            <div className="rounded-xl border border-nk-border bg-nk-surface overflow-hidden transition-all shadow-sm">
              <button
                type="button"
                onClick={() => setPeraturanAccordionOpen((prev) => !prev)}
                className="flex w-full items-center justify-between p-4 sm:p-5 text-left hover:bg-nk-warm/40 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="flex size-9 items-center justify-center rounded-lg bg-rose-50 text-rose-700 shrink-0">
                    <FileText className="size-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-nk-text">
                      Peraturan Kos (Opsional)
                    </h3>
                    <p className="text-xs text-nk-text-muted">
                      Dianjurkan diisi agar jelas bagi penyewa
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  {peraturanKos.length > 0 && (
                    <span className="rounded-full bg-nk-accent/10 px-2.5 py-0.5 text-xs font-semibold text-nk-accent">
                      {peraturanKos.length} diatur
                    </span>
                  )}
                  <ChevronDown
                    className={`size-4 text-nk-text-muted transition-transform duration-200 ${
                      peraturanAccordionOpen ? "rotate-180" : ""
                    }`}
                  />
                </div>
              </button>

              <AnimatePresence initial={false}>
                {peraturanAccordionOpen && (
                  <motion.div
                    key="accordion-peraturan-main"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.25, ease: "easeInOut" }}
                    className="overflow-hidden"
                  >
                    <div className="border-t border-nk-border bg-nk-warm/10 p-4 sm:p-6 space-y-6">
                      {/* SECTION 1: Kriteria Calon Penyewa */}
                      <div className="space-y-3">
                        <h4 className="text-sm font-semibold text-nk-text">
                          Kriteria Calon Penyewa
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {[
                            {
                              label: "Bisa untuk Semua",
                              icon: Users,
                              desc: "Terbuka bagi mahasiswa, karyawan, atau umum",
                            },
                            {
                              label: "Khusus Mahasiswa",
                              icon: GraduationCap,
                              desc: "Hanya untuk pelajar atau mahasiswa aktif",
                            },
                            {
                              label: "Khusus Karyawan",
                              icon: Briefcase,
                              desc: "Hanya untuk karyawan atau pekerja profesional",
                            },
                          ].map((item) => {
                            const isSelected = kriteriaPenyewa === item.label;
                            const Icon = item.icon;
                            return (
                              <button
                                key={item.label}
                                type="button"
                                onClick={() => setKriteriaPenyewa(item.label)}
                                className={`flex flex-col items-start p-3.5 rounded-lg border text-left transition-all cursor-pointer ${
                                  isSelected
                                    ? "border-nk-accent bg-nk-accent text-white shadow-sm ring-1 ring-nk-accent"
                                    : "border-nk-border bg-nk-surface text-nk-text hover:border-nk-accent/40 hover:bg-nk-warm"
                                }`}
                              >
                                <div className="flex items-center justify-between w-full">
                                  <Icon
                                    className={`size-4 ${
                                      isSelected ? "text-white" : "text-nk-text-muted"
                                    }`}
                                  />
                                  {isSelected && (
                                    <CheckCircle2 className="size-3.5 text-white" />
                                  )}
                                </div>
                                <span className="font-semibold text-sm mt-2.5">
                                  {item.label}
                                </span>
                                <span
                                  className={`text-xs mt-1 line-clamp-2 ${
                                    isSelected ? "text-white/80" : "text-nk-text-muted"
                                  }`}
                                >
                                  {item.desc}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* SECTION 2: Kapasitas Penghuni Maksimum per Kamar */}
                      <div className="pt-2 border-t border-nk-border">
                        <div className="flex items-center justify-between gap-4 py-1">
                          <h4 className="text-sm font-semibold text-nk-text">
                            Kapasitas Penghuni Maksimum per Kamar
                          </h4>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                setKapasitasMaksimal((v) => Math.max(1, v - 1))
                              }
                              className="flex size-9 items-center justify-center rounded-lg border border-nk-border bg-nk-surface text-nk-text hover:bg-nk-warm transition-colors cursor-pointer"
                            >
                              <Minus className="size-4" />
                            </button>
                            <span className="min-w-[70px] text-center text-sm font-semibold text-nk-text">
                              {kapasitasMaksimal} Orang
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setKapasitasMaksimal((v) => Math.min(5, v + 1))
                              }
                              className="flex size-9 items-center justify-center rounded-lg border border-nk-border bg-nk-surface text-nk-text hover:bg-nk-warm transition-colors cursor-pointer"
                            >
                              <Plus className="size-4" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* SECTION 3: Persyaratan dan Dokumen */}
                      <div className="pt-2 border-t border-nk-border space-y-3">
                        <h4 className="text-sm font-semibold text-nk-text">
                          Persyaratan dan Dokumen
                        </h4>

                        <div className="divide-y divide-nk-border/60 rounded-lg border border-nk-border bg-nk-surface px-4">
                          {/* Boleh bawa anak */}
                          <div>
                            <ToggleSwitch
                              checked={bolehBawaAnak}
                              onChange={setBolehBawaAnak}
                              label="Boleh bawa anak"
                            />
                            <AnimatePresence initial={false}>
                              {bolehBawaAnak && (
                                <motion.div
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: "auto" }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.25, ease: "easeInOut" }}
                                  className="overflow-hidden"
                                >
                                  <div className="mb-3 ml-2 rounded-lg border border-nk-accent/20 bg-nk-warm/50 p-3">
                                    <label className="flex cursor-pointer items-start gap-2.5 text-xs text-nk-text">
                                      <input
                                        type="checkbox"
                                        checked={wajibKartuKeluarga}
                                        onChange={(e) =>
                                          setWajibKartuKeluarga(e.target.checked)
                                        }
                                        className="mt-0.5 size-4 accent-[#3A2618]"
                                      />
                                      <div>
                                        <span className="text-sm font-medium text-nk-text">
                                          Wajib sertakan kartu keluarga saat pengajuan sewa
                                        </span>
                                        <p className="text-xs text-nk-text-muted mt-0.5">
                                          Dokumen untuk membawa anak
                                        </p>
                                      </div>
                                    </label>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>

                          {/* Boleh untuk pasutri */}
                          <div>
                            <ToggleSwitch
                              checked={bolehPasutri}
                              onChange={setBolehPasutri}
                              label="Boleh untuk pasutri"
                            />
                            <AnimatePresence initial={false}>
                              {bolehPasutri && (
                                <motion.div
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: "auto" }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.25, ease: "easeInOut" }}
                                  className="overflow-hidden"
                                >
                                  <div className="mb-3 ml-2 rounded-lg border border-nk-accent/20 bg-nk-warm/50 p-3">
                                    <label className="flex cursor-pointer items-start gap-2.5 text-xs text-nk-text">
                                      <input
                                        type="checkbox"
                                        checked={wajibBukuNikah}
                                        onChange={(e) =>
                                          setWajibBukuNikah(e.target.checked)
                                        }
                                        className="mt-0.5 size-4 accent-[#3A2618]"
                                      />
                                      <div>
                                        <span className="text-sm font-medium text-nk-text">
                                          Wajib sertakan buku nikah saat pengajuan sewa
                                        </span>
                                        <p className="text-xs text-nk-text-muted mt-0.5">
                                          Dokumen untuk pasutri
                                        </p>
                                      </div>
                                    </label>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>

                          {/* Wajib sertakan KTP */}
                          <ToggleSwitch
                            checked={wajibKtp}
                            onChange={setWajibKtp}
                            label="Wajib sertakan KTP saat pengajuan sewa"
                          />

                          {/* Boleh bawa hewan */}
                          <ToggleSwitch
                            checked={bolehBawaHewan}
                            onChange={setBolehBawaHewan}
                            label="Boleh bawa hewan"
                          />
                        </div>
                      </div>

                      {/* SECTION 4: Sub-Akordion Gabungan */}
                      <div className="pt-2 border-t border-nk-border space-y-3">
                        <h4 className="text-sm font-semibold text-nk-text">
                          Tata Tertib & Ketentuan Lainnya
                        </h4>

                        <div className="space-y-3">
                          {/* Sub-Akordion 1: Akses Jam Malam */}
                          <div className="rounded-lg border border-nk-border bg-nk-surface overflow-hidden">
                            <button
                              type="button"
                              onClick={() => toggleSubAccordion("jamMalam")}
                              className="flex w-full items-center justify-between p-3.5 text-left hover:bg-nk-warm/40 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5">
                                <Clock className="size-4 text-nk-text-muted" />
                                <span className="text-sm font-medium text-nk-text">
                                  Akses Jam Malam
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-nk-accent font-medium">
                                  {aksesJamMalam === "Akses 24 jam"
                                    ? "Akses 24 Jam"
                                    : `Jam Malam (${jamMalamText})`}
                                </span>
                                <ChevronDown
                                  className={`size-3.5 text-nk-text-muted transition-transform duration-200 ${
                                    subAccordionOpen.jamMalam ? "rotate-180" : ""
                                  }`}
                                />
                              </div>
                            </button>
                            <AnimatePresence initial={false}>
                              {subAccordionOpen.jamMalam && (
                                <motion.div
                                  key="sub-jam-malam"
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: "auto" }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.25, ease: "easeInOut" }}
                                  className="overflow-hidden"
                                >
                                  <div className="border-t border-nk-border bg-nk-warm/20 p-4 space-y-3">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                      {[
                                        {
                                          val: "Akses 24 jam",
                                          label: "Akses 24 Jam",
                                          desc: "Penyewa memegang kunci gerbang bebas keluar masuk",
                                        },
                                        {
                                          val: "Ada jam malam",
                                          label: "Ada Jam Malam",
                                          desc: "Pintu gerbang ditutup pada jam yang ditentukan",
                                        },
                                      ].map((opt) => {
                                        const selected = aksesJamMalam === opt.val;
                                        return (
                                          <button
                                            key={opt.val}
                                            type="button"
                                            onClick={() => setAksesJamMalam(opt.val)}
                                            className={`flex flex-col items-start p-3 rounded-lg border text-left transition-all cursor-pointer ${
                                              selected
                                                ? "border-nk-accent bg-nk-accent text-white shadow-sm ring-1 ring-nk-accent"
                                                : "border-nk-border bg-nk-surface text-nk-text hover:bg-nk-warm"
                                            }`}
                                          >
                                            <span className="text-sm font-medium">
                                              {opt.label}
                                            </span>
                                            <span
                                              className={`text-xs mt-0.5 ${
                                                selected
                                                  ? "text-white/80"
                                                  : "text-nk-text-muted"
                                              }`}
                                            >
                                              {opt.desc}
                                            </span>
                                          </button>
                                        );
                                      })}
                                    </div>

                                    <AnimatePresence initial={false}>
                                      {aksesJamMalam === "Ada jam malam" && (
                                        <motion.div
                                          initial={{ opacity: 0, height: 0 }}
                                          animate={{ opacity: 1, height: "auto" }}
                                          exit={{ opacity: 0, height: 0 }}
                                          transition={{ duration: 0.2, ease: "easeInOut" }}
                                          className="overflow-hidden"
                                        >
                                          <div className="pt-2 flex items-center gap-3">
                                            <label className="text-xs text-nk-text font-medium whitespace-nowrap">
                                              Pukul Gerbang Ditutup:
                                            </label>
                                            <Select
                                              value={jamMalamText}
                                              onValueChange={(v) => v && setJamMalamText(v)}
                                              items={CURFEW_TIME_OPTIONS}
                                            >
                                              <SelectTrigger className="h-9 w-36 bg-nk-surface text-xs">
                                                <SelectValue />
                                              </SelectTrigger>
                                              <SelectContent>
                                                {CURFEW_TIME_OPTIONS.map((opt) => (
                                                  <SelectItem key={opt.value} value={opt.value}>
                                                    {opt.label}
                                                  </SelectItem>
                                                ))}
                                              </SelectContent>
                                            </Select>
                                          </div>
                                        </motion.div>
                                      )}
                                    </AnimatePresence>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>

                          {/* Sub-Akordion 2: Larangan Penyewa */}
                          <div className="rounded-lg border border-nk-border bg-nk-surface overflow-hidden">
                            <button
                              type="button"
                              onClick={() => toggleSubAccordion("larangan")}
                              className="flex w-full items-center justify-between p-3.5 text-left hover:bg-nk-warm/40 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5">
                                <Ban className="size-4 text-nk-text-muted" />
                                <span className="text-sm font-medium text-nk-text">
                                  Larangan Penyewa
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                {laranganPenyewa.length > 0 && (
                                  <span className="text-xs text-nk-accent font-medium">
                                    {laranganPenyewa.length} larangan aktif
                                  </span>
                                )}
                                <ChevronDown
                                  className={`size-3.5 text-nk-text-muted transition-transform duration-200 ${
                                    subAccordionOpen.larangan ? "rotate-180" : ""
                                  }`}
                                />
                              </div>
                            </button>
                            <AnimatePresence initial={false}>
                              {subAccordionOpen.larangan && (
                                <motion.div
                                  key="sub-larangan"
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: "auto" }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.25, ease: "easeInOut" }}
                                  className="overflow-hidden"
                                >
                                  <div className="border-t border-nk-border bg-nk-warm/20 p-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                      {[
                                        "Dilarang merokok di dalam kamar",
                                        "Dilarang membawa minuman keras dan obat-obatan terlarang",
                                        "Dilarang membuat kegaduhan / jam tenang setelah 22:00",
                                        "Dilarang memasak di dalam kamar",
                                        "Dilarang merusak atau memaku dinding kamar tanpa izin",
                                        "Dilarang menggunakan alat elektronik watt besar tanpa izin",
                                      ].map((rule) => {
                                        const checked = laranganPenyewa.includes(rule);
                                        return (
                                          <label
                                            key={rule}
                                            className={`flex items-start gap-2.5 rounded-lg border p-2.5 cursor-pointer transition-all ${
                                              checked
                                                ? "border-nk-accent bg-nk-surface shadow-xs text-nk-text font-medium"
                                                : "border-nk-border bg-nk-surface/60 text-nk-text-muted hover:bg-nk-surface"
                                            }`}
                                          >
                                            <input
                                              type="checkbox"
                                              checked={checked}
                                              onChange={() =>
                                                toggleArrayItem(
                                                  laranganPenyewa,
                                                  setLaranganPenyewa,
                                                  rule
                                                )
                                              }
                                              className="mt-0.5 size-4 accent-[#3A2618]"
                                            />
                                            <span className="text-sm text-nk-text leading-tight">{rule}</span>
                                          </label>
                                        );
                                      })}
                                    </div>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>

                          {/* Sub-Akordion 3: Peraturan Tamu */}
                          <div className="rounded-lg border border-nk-border bg-nk-surface overflow-hidden">
                            <button
                              type="button"
                              onClick={() => toggleSubAccordion("tamu")}
                              className="flex w-full items-center justify-between p-3.5 text-left hover:bg-nk-warm/40 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5">
                                <Users className="size-4 text-nk-text-muted" />
                                <span className="text-sm font-medium text-nk-text">
                                  Peraturan Tamu
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-nk-accent font-medium">
                                  {bolehTerimaTamu
                                    ? `${peraturanTamu.length} aturan tamu`
                                    : "Tamu dilarang"}
                                </span>
                                <ChevronDown
                                  className={`size-3.5 text-nk-text-muted transition-transform duration-200 ${
                                    subAccordionOpen.tamu ? "rotate-180" : ""
                                  }`}
                                />
                              </div>
                            </button>
                            <AnimatePresence initial={false}>
                              {subAccordionOpen.tamu && (
                                <motion.div
                                  key="sub-tamu"
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: "auto" }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.25, ease: "easeInOut" }}
                                  className="overflow-hidden"
                                >
                                  <div className="border-t border-nk-border bg-nk-warm/20 p-4 space-y-3">
                                    <ToggleSwitch
                                      checked={bolehTerimaTamu}
                                      onChange={setBolehTerimaTamu}
                                      label="Boleh menerima tamu?"
                                    />

                                    <AnimatePresence initial={false}>
                                      {bolehTerimaTamu && (
                                        <motion.div
                                          initial={{ opacity: 0, height: 0 }}
                                          animate={{ opacity: 1, height: "auto" }}
                                          exit={{ opacity: 0, height: 0 }}
                                          transition={{ duration: 0.25, ease: "easeInOut" }}
                                          className="overflow-hidden"
                                        >
                                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                                            {[
                                              "Dilarang membawa tamu lawan jenis ke dalam kamar",
                                              "Tamu menginap dikenakan biaya tambahan",
                                              "Tamu boleh menginap (maks. 2 hari / seizin pengelola)",
                                              "Ada jam malam untuk tamu berkunjung",
                                            ].map((rule) => {
                                              const checked = peraturanTamu.includes(rule);
                                              return (
                                                <label
                                                  key={rule}
                                                  className={`flex items-start gap-2.5 rounded-lg border p-2.5 cursor-pointer transition-all ${
                                                    checked
                                                      ? "border-nk-accent bg-nk-surface shadow-xs text-nk-text font-medium"
                                                      : "border-nk-border bg-nk-surface/60 text-nk-text-muted hover:bg-nk-surface"
                                                  }`}
                                                >
                                                  <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() =>
                                                      toggleArrayItem(
                                                        peraturanTamu,
                                                        setPeraturanTamu,
                                                        rule
                                                      )
                                                    }
                                                    className="mt-0.5 size-4 accent-[#3A2618]"
                                                  />
                                                  <span className="text-sm text-nk-text leading-tight">{rule}</span>
                                                </label>
                                              );
                                            })}
                                          </div>
                                        </motion.div>
                                      )}
                                    </AnimatePresence>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>

                          {/* Sub-Akordion 4: Lainnya */}
                          <div className="rounded-lg border border-nk-border bg-nk-surface overflow-hidden">
                            <button
                              type="button"
                              onClick={() => toggleSubAccordion("lainnya")}
                              className="flex w-full items-center justify-between p-3.5 text-left hover:bg-nk-warm/40 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5">
                                <AlertTriangle className="size-4 text-nk-text-muted" />
                                <span className="text-sm font-medium text-nk-text">
                                  Lainnya
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                {peraturanLainnya.length > 0 && (
                                  <span className="text-xs text-nk-accent font-medium">
                                    {peraturanLainnya.length} dipilih
                                  </span>
                                )}
                                <ChevronDown
                                  className={`size-3.5 text-nk-text-muted transition-transform duration-200 ${
                                    subAccordionOpen.lainnya ? "rotate-180" : ""
                                  }`}
                                />
                              </div>
                            </button>
                            <AnimatePresence initial={false}>
                              {subAccordionOpen.lainnya && (
                                <motion.div
                                  key="sub-lainnya"
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: "auto" }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.25, ease: "easeInOut" }}
                                  className="overflow-hidden"
                                >
                                  <div className="border-t border-nk-border bg-nk-warm/20 p-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                      {[
                                        "Denda atas kerusakan fasilitas atau barang inventaris kos",
                                        "Wajib ikut piket kebersihan lingkungan kos",
                                        "Hemat penggunaan air dan listrik bersama",
                                        "Memarkir kendaraan dengan tertib dan rapi",
                                        "Membuang sampah pada tempat yang disediakan tiap hari",
                                        "Wajib mengunci gerbang utama saat keluar masuk",
                                      ].map((rule) => {
                                        const checked = peraturanLainnya.includes(rule);
                                        return (
                                          <label
                                            key={rule}
                                            className={`flex items-start gap-2.5 rounded-lg border p-2.5 cursor-pointer transition-all ${
                                              checked
                                                ? "border-nk-accent bg-nk-surface shadow-xs text-nk-text font-medium"
                                                : "border-nk-border bg-nk-surface/60 text-nk-text-muted hover:bg-nk-surface"
                                            }`}
                                          >
                                            <input
                                              type="checkbox"
                                              checked={checked}
                                              onChange={() =>
                                                toggleArrayItem(
                                                  peraturanLainnya,
                                                  setPeraturanLainnya,
                                                  rule
                                                )
                                              }
                                              className="mt-0.5 size-4 accent-[#3A2618]"
                                            />
                                            <span className="text-sm text-nk-text leading-tight">{rule}</span>
                                          </label>
                                        );
                                      })}
                                    </div>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Section DI LUAR Akordion: Deskripsi Kos */}
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-nk-text">
                  Deskripsi Kos <span className="text-rose-500">*</span>
                </label>
                <span className="text-xs text-nk-text-muted">
                  Minimal 20 karakter ({deskripsiKos.trim().length}/20)
                </span>
              </div>
              <textarea
                rows={4}
                required
                value={deskripsiKos}
                onChange={(e) => setDeskripsiKos(e.target.value)}
                placeholder="Ceritakan keunggulan kos, suasana sekitar, akses kampus terdekat, atau catatan penting lainnya..."
                className="w-full rounded-lg border border-nk-border bg-nk-surface p-3.5 text-sm text-nk-text placeholder:text-nk-text-muted focus:border-nk-accent focus:outline-none"
              />
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(4)}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-nk-border bg-nk-surface px-5 text-sm font-medium text-nk-text hover:bg-nk-warm transition-colors"
              >
                <ChevronLeft className="size-4" />
                Kembali
              </button>
              <button
                type="button"
                disabled={!isStep5Valid}
                onClick={() => setStep(6)}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-nk-accent px-6 text-sm font-medium text-nk-text-inverse transition-all hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Lengkapi Data Rekening
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* STEP 6: DATA REKENING & FINISH */}
        {/* ========================================================= */}
        {step === 6 && (
          <div className="space-y-8 rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 sm:p-8 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold tracking-tight text-nk-text">
                  {isEn ? "6. Payout Bank Account & Verification" : "6. Lengkapi Data Diri & Rekening Anda"}
                </h2>
                {isUsingSavedAccount && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-medium text-emerald-800">
                    <CheckCircle2 className="size-3.5 text-emerald-600" />
                    Rekening Utama Tersimpan
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-nk-text-muted">
                Rekening bank ini digunakan untuk penyaluran dana pembayaran sewa dari penyewa kos.
              </p>
            </div>

            {/* Catatan Edukasi Pencairan Dana & Kesesuaian KTP */}
            <div className="rounded-xl border border-nk-border bg-nk-warm/30 p-4 sm:p-5 space-y-3">
              <div className="flex items-start gap-3">
                <div className="flex size-9 items-center justify-center rounded-lg bg-nk-accent/10 text-nk-accent shrink-0 mt-0.5">
                  <ShieldCheck className="size-5" />
                </div>
                <div className="space-y-2 flex-1">
                  <h3 className="text-sm font-semibold text-nk-text">
                    Ketentuan Pencairan Dana & Verifikasi Rekening
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs text-nk-text-muted leading-relaxed">
                    <div className="rounded-lg border border-nk-border/60 bg-nk-surface p-3 space-y-1">
                      <span className="font-semibold text-nk-text flex items-center gap-1.5">
                        <Clock className="size-3.5 text-nk-accent" />
                        Pencairan Pasca Check-In
                      </span>
                      <p>
                        Pembayaran penyewa ditampung aman oleh sistem penampungan (Midtrans) dan baru dicairkan ke rekening Anda setelah penyewa tiba di lokasi kos dan mengonfirmasi check-in.
                      </p>
                    </div>
                    <div className="rounded-lg border border-nk-border/60 bg-nk-surface p-3 space-y-1">
                      <span className="font-semibold text-nk-text flex items-center gap-1.5">
                        <IdCard className="size-3.5 text-nk-accent" />
                        Kesesuaian Identitas KTP
                      </span>
                      <p>
                        Pastikan nama pemilik rekening sesuai atau terafiliasi dengan identitas KTP Anda demi kelancaran proses audit pencairan dana dan mencegah penolakan transfer antar-bank.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-nk-text">
                  Nama Lengkap Pemilik Kos <span className="text-rose-500">*</span>
                </span>
                <input
                  type="text"
                  required
                  value={namaPemilik}
                  onChange={(e) => handleNamaPemilikChange(e.target.value)}
                  placeholder="Nama lengkap sesuai KTP"
                  className="h-11 rounded-lg border border-nk-border bg-nk-bg px-4 text-sm text-nk-text placeholder:text-nk-text-muted focus:border-nk-accent focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-nk-text">
                  Pilihan Bank <span className="text-rose-500">*</span>
                </span>
                <Select
                  value={namaBank}
                  onValueChange={(v) => {
                    if (!v) return;
                    setNamaBank(v);
                    setIsUsingSavedAccount(false);
                  }}
                  items={NEW_PROP_BANK_OPTIONS}
                >
                  <SelectTrigger className="h-11 w-full bg-nk-surface">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {NEW_PROP_BANK_OPTIONS.map((b) => (
                      <SelectItem key={b.value} value={b.value}>
                        {b.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>

              {/* Nomor Rekening Bank */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-nk-text">
                    Nomor Rekening Bank <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] text-nk-text-muted">
                    8–20 digit angka
                  </span>
                </div>
                <input
                  type="text"
                  required
                  value={nomorRekening}
                  onChange={(e) => handleNomorRekeningChange(e.target.value)}
                  placeholder="Contoh: 1234567890 (nomor rekening bank Anda)"
                  className={`h-11 rounded-lg border bg-nk-bg px-4 text-sm placeholder:text-nk-text-muted focus:outline-none transition-colors ${
                    nomorRekening.length >= 8
                      ? isAccountNumberValid
                        ? "border-emerald-500 text-nk-text focus:border-emerald-600 focus:ring-1 focus:ring-emerald-500"
                        : "border-rose-500 text-rose-900 focus:border-rose-600 focus:ring-1 focus:ring-rose-500"
                      : "border-nk-border text-nk-text focus:border-nk-accent"
                  }`}
                />

                {/* Feedback Nomor Rekening */}
                {nomorRekening.length >= 8 && (
                  <div className="pt-0.5">
                    {isAccountNumberValid ? (
                      <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                        <CheckCircle2 className="size-3.5 text-emerald-600 shrink-0" />
                        <span>Nomor rekening valid ({nomorRekening.length} digit)</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-xs text-rose-600 font-medium">
                        <AlertCircle className="size-3.5 text-rose-500 shrink-0" />
                        <span>Nomor rekening maksimal 20 digit angka.</span>
                      </div>
                    )}
                  </div>
                )}
                {nomorRekening.length > 0 && nomorRekening.length < 8 && (
                  <p className="text-xs text-nk-text-muted">
                    Masukkan minimal 8 digit nomor rekening.
                  </p>
                )}
              </div>

              {/* Nama Pemilik Rekening */}
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-nk-text">
                  Nama Pemilik Rekening <span className="text-rose-500">*</span>
                </span>
                <input
                  type="text"
                  required
                  value={namaPemilikRekening}
                  disabled={samaDenganNamaAkun}
                  onChange={(e) => {
                    setNamaPemilikRekening(e.target.value);
                    setIsUsingSavedAccount(false);
                  }}
                  placeholder="Nama sesuai buku tabungan"
                  className="h-11 rounded-lg border border-nk-border bg-nk-bg px-4 text-sm text-nk-text placeholder:text-nk-text-muted focus:border-nk-accent focus:outline-none disabled:bg-nk-warm/60 disabled:cursor-not-allowed"
                />
                <label className="flex items-center gap-2 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={samaDenganNamaAkun}
                    onChange={(e) => {
                      setSamaDenganNamaAkun(e.target.checked);
                      if (e.target.checked) {
                        setNamaPemilikRekening(namaPemilik);
                      }
                    }}
                    className="size-4 accent-[#3A2618]"
                  />
                  <span className="text-xs text-nk-text-muted">
                    Nama pemilik rekening sama dengan nama pemilik kos di atas
                  </span>
                </label>
              </div>

              {/* Opsi Simpan Rekening untuk Kos Berikutnya */}
              <div className="rounded-lg border border-nk-border bg-nk-warm/20 p-3.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={simpanRekeningUtama}
                    onChange={(e) => setSimpanRekeningUtama(e.target.checked)}
                    className="mt-0.5 size-4 accent-[#3A2618]"
                  />
                  <div>
                    <span className="text-sm font-medium text-nk-text">
                      Simpan sebagai rekening utama untuk properti kos berikutnya
                    </span>
                    <p className="text-xs text-nk-text-muted mt-0.5">
                      Pilihan bank dan nomor rekening ini akan otomatis terisi saat Anda mendaftarkan properti kos baru di masa mendatang.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            {/* Review Summary Card */}
            <div className="rounded-xl border border-nk-border bg-nk-warm/40 p-5 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-nk-text-muted">
                Ringkasan Properti yang Didaftarkan
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-nk-text-muted block">Nama Properti:</span>
                  <span className="font-semibold text-nk-text">Kos {namaKos}</span>
                </div>
                <div>
                  <span className="text-nk-text-muted block">Tipe Penghuni:</span>
                  <span className="font-semibold text-nk-text">
                    {gender === "MALE" ? "Putra" : gender === "FEMALE" ? "Putri" : "Campur"}
                  </span>
                </div>
                <div>
                  <span className="text-nk-text-muted block">Total Kamar:</span>
                  <span className="font-semibold text-nk-text">{totalKamar} Kamar</span>
                </div>
                <div>
                  <span className="text-nk-text-muted block">Tarif Sewa:</span>
                  <span className="font-semibold text-emerald-700">
                    {formatIDR(parseInt(hargaPerbulan.replace(/\D/g, "") || "0", 10))} / bln
                  </span>
                </div>
              </div>
            </div>

            {/* Error & Validation Feedback on Step 6 */}
            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-700">
                <p className="font-semibold">Pendaftaran Gagal:</p>
                <p className="mt-0.5">{errorMsg}</p>
              </div>
            )}
            {!isStep6Valid && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800">
                <p className="font-semibold mb-1">Sebelum mendaftarkan kos, mohon lengkapi data rekening penerima:</p>
                <ul className="list-disc list-inside space-y-0.5">
                  {namaPemilik.trim().length < 2 && <li>Nama pemilik kos minimal 2 karakter.</li>}
                  {!isAccountNumberValid && <li>Nomor rekening harus berupa 8–20 digit angka.</li>}
                  {namaPemilikRekening.trim().length < 2 && <li>Nama pemilik rekening minimal 2 karakter.</li>}
                </ul>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(5)}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-nk-border bg-nk-surface px-5 text-sm font-medium text-nk-text hover:bg-nk-warm transition-colors"
              >
                <ChevronLeft className="size-4" />
                Kembali
              </button>
              <button
                type="button"
                disabled={!isStep6Valid || isPending}
                onClick={handleSubmitKos}
                className="inline-flex h-12 items-center gap-2 rounded-lg bg-nk-accent px-8 text-sm font-medium text-nk-text-inverse shadow-sm transition-all hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Menyimpan Data Kos...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-4" />
                    Daftarkan Kos Sekarang
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* POPUP MODAL: KOS TELAH DITAMBAHKAN */}
        {/* ========================================================= */}
        <Dialog open={showSuccessModal} onOpenChange={setShowSuccessModal}>
          <DialogContent className="sm:max-w-md p-6 text-center">
            <DialogHeader className="flex flex-col items-center">
              <div className="mb-4 flex size-14 items-center justify-center rounded-xl border border-[#BFDCC5] bg-[#E9F4EC] text-[#2F6B3C]">
                <CheckCircle2 className="size-7 stroke-[2]" aria-hidden="true" />
              </div>
              <DialogTitle className="text-2xl font-semibold tracking-tight text-nk-text">
                {isEn ? "Property Submitted!" : "Kos Telah Ditambahkan!"}
              </DialogTitle>
              <DialogDescription className="mt-2 text-sm leading-relaxed text-nk-text-muted">
                {isEn
                  ? "Your kost listing is now in the NgeKos Admin verification queue (estimated 24 hours). You can monitor its status from your dashboard."
                  : "Iklan kos Anda berhasil dibuat dan kini dalam antrean verifikasi oleh tim Admin NgeKos (estimasi 1x24 jam). Anda dapat memantau status properti melalui dashboard."}
              </DialogDescription>
            </DialogHeader>

            <div className="mt-6 flex flex-col gap-2.5">
              <Link
                href="/owner/properties"
                className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-nk-accent px-6 text-sm font-medium text-nk-text-inverse transition-all hover:opacity-90 active:scale-[0.99]"
              >
                {isEn ? "View My Properties" : "Lihat Daftar Properti Saya"}
              </Link>
              <Link
                href="/owner"
                className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-nk-border bg-nk-surface px-6 text-sm font-medium text-nk-text hover:bg-nk-warm transition-colors"
              >
                {isEn ? "Open Owner Dashboard" : "Buka Dashboard Pemilik"}
              </Link>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardShell>
  );
}
