import { useEffect } from "react";
import { useAuth, useUser } from "@clerk/clerk-react";
import { api } from "../api";
import { setAuthTokenProvider } from "../services/httpClient";
import { EMPTY_FARMER, useFarmerAuth } from "./authContext";
import type { FarmerProfile } from "./types";

export default function ClerkAuthBridge() {
  const { isLoaded, isSignedIn, getToken, signOut } = useAuth();
  const { user } = useUser();
  const {
    farmer,
    setAuthLoading,
    applyExternalSession,
    clearExternalSession,
    registerExternalSignOut,
  } = useFarmerAuth();

  useEffect(() => {
    setAuthTokenProvider(() => getToken());
    registerExternalSignOut?.(async () => {
      await signOut();
    });
    return () => {
      setAuthTokenProvider(null);
      registerExternalSignOut?.(null);
    };
  }, [getToken, signOut, registerExternalSignOut]);

  useEffect(() => {
    if (!isLoaded) {
      setAuthLoading?.(true);
      return;
    }

    if (!isSignedIn || !user) {
      setAuthLoading?.(false);
      clearExternalSession?.();
      return;
    }

    let cancelled = false;
    const syncProfile = async () => {
      const primaryPhone = user.primaryPhoneNumber?.phoneNumber?.replace(/\D/g, "") || "";
      const primaryEmail = user.primaryEmailAddress?.emailAddress || "";
      const fullName = user.fullName || user.firstName || "";

      const fallbackProfile: FarmerProfile = {
        ...EMPTY_FARMER,
        ...farmer,
        id: user.id,
        phone: primaryPhone || farmer.phone || "",
        name: fullName || farmer.name || "",
      };

      try {
        const res = await api.auth.clerkSync({
          email: primaryEmail,
          phone: primaryPhone,
          name: fullName,
        });
        if (cancelled) return;
        const p = res.profile || {};
        applyExternalSession?.({
          ...fallbackProfile,
          id: res.userId || user.id,
          phone: p.phone || primaryPhone || "",
          name: p.name || fullName || "",
          village: p.village || "",
          district: p.district || "",
          state: p.state || "",
          landAreaAcres: Number(p.landAreaAcres) || 0,
          primaryCrop: p.primaryCrop || "",
          soilType: p.soilType || "Alluvial Soil",
          irrigationSource: p.irrigationSource || "Tube Well / Borewell",
          preferredLanguage: p.preferredLanguage || farmer.preferredLanguage || "en",
          avatarIcon: p.avatarIcon || "farmer",
        });
      } catch {
        if (!cancelled) applyExternalSession?.(fallbackProfile);
      } finally {
        if (!cancelled) setAuthLoading?.(false);
      }
    };

    void syncProfile();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, user?.id]);

  return null;
}
