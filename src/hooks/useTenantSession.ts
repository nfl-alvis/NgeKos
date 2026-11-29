"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/components/SessionProvider";
import type { Property } from "@/lib/data/types";

export interface TenantData {
  id: string;
  name: string;
  email: string;
  phone: string;
  roomNumber: string;
  roomType: string;
  floor: number;
  sizeM2: number;
  monthlyRent: number;
  startDate: string;
  endDate: string;
  durationMonths: number;
  depositAmount: number;
  depositInfo: string;
  noticePeriodId: string;
  noticePeriodEn: string;
  joinedAt: string;
  propertyName: string;
  propertySlug: string;
  propertyAddress: string;
  propertyCity: string;
  property: Property | null;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  isDemo: boolean;
  hasActiveBooking: boolean;
  bookingCode?: string;
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
}

const DEFAULT_NOTICE_ID = "30 hari sebelum berakhir";
const DEFAULT_NOTICE_EN = "30 days before the end date";

const initialTenantData: TenantData = {
  id: "",
  name: "",
  email: "",
  phone: "",
  roomNumber: "",
  roomType: "",
  floor: 1,
  sizeM2: 0,
  monthlyRent: 0,
  startDate: "",
  endDate: "",
  durationMonths: 1,
  depositAmount: 0,
  depositInfo: "",
  noticePeriodId: DEFAULT_NOTICE_ID,
  noticePeriodEn: DEFAULT_NOTICE_EN,
  joinedAt: "",
  propertyName: "",
  propertySlug: "",
  propertyAddress: "",
  propertyCity: "",
  property: null,
  ownerName: "",
  ownerPhone: "",
  ownerEmail: "",
  isDemo: false,
  hasActiveBooking: false,
  bookingCode: "",
  checkedInAt: null,
  checkedOutAt: null,
};

export function useTenantSession() {
  const { user, ready } = useSession();
  const [data, setData] = useState<TenantData>(initialTenantData);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ready) return;

    let isMounted = true;

    async function loadTenantData() {
      try {
        const res = await fetch("/api/bookings");
        if (!res.ok) {
          if (isMounted) setLoading(false);
          return;
        }

        const json = await res.json();
        const bookings = Array.isArray(json?.data) ? json.data : [];

        const activeBooking =
          bookings.find((b: any) => b.status === "ACTIVE") ||
          bookings.find((b: any) => b.status === "APPROVED_AWAITING_PAYMENT") ||
          bookings[0];

        if (activeBooking && isMounted) {
          const propSlug = activeBooking.property?.slug || activeBooking.propertyId || "";
          const sDate =
            typeof activeBooking.startDate === "string"
              ? activeBooking.startDate.slice(0, 10)
              : "";
          const dMonths = Number(activeBooking.durationMonths) || 1;
          const endD = sDate ? new Date(sDate) : new Date();
          endD.setMonth(endD.getMonth() + dMonths);
          const eDate = endD.toISOString().slice(0, 10);

          setData({
            id: activeBooking.id,
            bookingCode: activeBooking.code || activeBooking.id,
            name: user?.name || activeBooking.applicant?.fullName || "",
            email: user?.email || activeBooking.applicant?.email || "",
            phone: activeBooking.applicant?.phone || "",
            roomNumber: activeBooking.roomUnit?.number || activeBooking.roomNumber || "-",
            roomType: activeBooking.roomType?.name || "Kamar",
            floor: Number(activeBooking.roomUnit?.floor || 1),
            sizeM2: Number(activeBooking.roomType?.sizeM2 || 0),
            monthlyRent: Number(activeBooking.monthlyPriceSnapshot) || 0,
            startDate: sDate,
            endDate: eDate,
            durationMonths: dMonths,
            depositAmount: Number(activeBooking.depositSnapshot) || 0,
            depositInfo: activeBooking.depositSnapshot
              ? `DP Rp ${Number(activeBooking.depositSnapshot).toLocaleString("id-ID")}`
              : "",
            noticePeriodId: DEFAULT_NOTICE_ID,
            noticePeriodEn: DEFAULT_NOTICE_EN,
            joinedAt: sDate,
            propertyName: activeBooking.property?.name || "Kost",
            propertySlug: propSlug,
            propertyAddress: activeBooking.property?.address || "-",
            propertyCity: activeBooking.property?.city || "",
            property: null,
            ownerName: activeBooking.property?.owner?.fullName || "",
            ownerPhone: activeBooking.property?.owner?.phone || "",
            ownerEmail: "",
            isDemo: false,
            hasActiveBooking: activeBooking.status === "ACTIVE",
            checkedInAt: activeBooking.checkedInAt || null,
            checkedOutAt: activeBooking.checkedOutAt || null,
          });
        } else if (user && isMounted) {
          setData({
            ...initialTenantData,
            name: user.name || "",
            email: user.email || "",
          });
        }
      } catch {
        // Biarkan state default kosong bila gagal memuat booking
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadTenantData();

    return () => {
      isMounted = false;
    };
  }, [user, ready]);

  return { tenant: data, loading };
}
